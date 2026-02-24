#!/usr/bin/env node
/**
 * check-workspace-templates.js
 *
 * Validates all FMEA workspace templates against the schema and
 * runs consistency checks.
 *
 * Usage:
 *   node scripts/check-workspace-templates.js
 *   node scripts/check-workspace-templates.js --verbose
 */

const fs = require('fs');
const path = require('path');

const TEMPLATES_DIR = path.join(__dirname, '..', 'src', 'templates');
const SCHEMA_FILE   = path.join(__dirname, '..', 'src', 'schemas', 'workspace-template.schema.json');
const INDEX_FILE    = path.join(TEMPLATES_DIR, 'index.json');

const verbose = process.argv.includes('--verbose');

// ─── Colour helpers ─────────────────────────────────────────────────────────
const green  = (s) => `\x1b[32m${s}\x1b[0m`;
const red    = (s) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const bold   = (s) => `\x1b[1m${s}\x1b[0m`;

// ─── Helpers ─────────────────────────────────────────────────────────────────
function log(msg)         { console.log(msg); }
function logV(msg)        { if (verbose) console.log('  ' + msg); }
function pass(label)      { log(`  ${green('✔')} ${label}`); }
function fail(label, msg) { log(`  ${red('✘')} ${label}`); if (msg) log(`    ${red(msg)}`); }
function warn(label, msg) { log(`  ${yellow('⚠')} ${label}`); if (msg) log(`    ${yellow(msg)}`); }

// ─── Schema validation (minimal, no ajv dependency) ──────────────────────────
function validateAgainstSchema(template, schema) {
  const errors = [];

  // Check required top-level fields
  for (const field of (schema.required || [])) {
    if (template[field] === undefined || template[field] === null) {
      errors.push(`Missing required field: "${field}"`);
    }
  }

  // Check type enum
  if (schema.properties && schema.properties.type && schema.properties.type.enum) {
    if (!schema.properties.type.enum.includes(template.type)) {
      errors.push(
        `Invalid type "${template.type}". Allowed: ${schema.properties.type.enum.join(', ')}`
      );
    }
  }

  // Columns: each must have id, label, type
  if (Array.isArray(template.columns)) {
    template.columns.forEach((col, i) => {
      for (const f of ['id', 'label', 'type']) {
        if (!col[f]) errors.push(`Column[${i}] missing required field "${f}"`);
      }
      const allowedTypes = ['text', 'number', 'rating', 'computed', 'select'];
      if (col.type && !allowedTypes.includes(col.type)) {
        errors.push(`Column[${i}] ("${col.id}") has unknown type "${col.type}"`);
      }
      if (col.type === 'computed' && (!col.computedFrom || col.computedFrom.length === 0)) {
        errors.push(`Column[${i}] ("${col.id}") is type=computed but missing "computedFrom"`);
      }
    });
  }

  return errors;
}

// ─── Business-logic checks ───────────────────────────────────────────────────
function checkBusinessLogic(template) {
  const issues = [];

  // Rating scales must cover 1–10
  for (const scaleName of ['severity', 'occurrence', 'detection']) {
    const scale = (template.ratingScales || {})[scaleName];
    if (!scale) { issues.push(`Missing ratingScale "${scaleName}"`); continue; }
    const values = scale.map((e) => e.value);
    for (let v = 1; v <= 10; v++) {
      if (!values.includes(v)) issues.push(`ratingScale "${scaleName}" missing value ${v}`);
    }
  }

  // Every required column must have a defaultValue defined (null allowed)
  const requiredCols = (template.columns || []).filter((c) => c.required && c.type !== 'computed');
  for (const col of requiredCols) {
    if (col.defaultValue === undefined) {
      issues.push(`Required column "${col.id}" has no defaultValue`);
    }
  }

  // Check example rows reference valid column ids
  const colIds = new Set((template.columns || []).map((c) => c.id));
  for (const [i, row] of (template.rows || []).entries()) {
    for (const key of Object.keys(row)) {
      if (!colIds.has(key)) {
        issues.push(`Example row[${i}] has key "${key}" not in columns`);
      }
    }
  }

  // Computed columns should reference existing columns
  for (const col of (template.columns || []).filter((c) => c.type === 'computed')) {
    for (const ref of (col.computedFrom || [])) {
      if (!colIds.has(ref)) {
        issues.push(`Column "${col.id}" computedFrom unknown column "${ref}"`);
      }
    }
  }

  return issues;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
function main() {
  log(bold('\n=== FMEA Workspace Template Check ===\n'));

  let overallPassed = true;

  // 1. Load schema
  if (!fs.existsSync(SCHEMA_FILE)) {
    fail('Schema file exists', SCHEMA_FILE);
    process.exit(1);
  }
  const schema = JSON.parse(fs.readFileSync(SCHEMA_FILE, 'utf-8'));
  pass('Schema file exists and is valid JSON');

  // 2. Load index
  if (!fs.existsSync(INDEX_FILE)) {
    fail('Template index exists', INDEX_FILE);
    process.exit(1);
  }
  const index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
  pass(`Template index exists (${index.templates.length} templates registered)`);

  // 3. Validate each template
  log('');
  log(bold('Checking templates:'));

  for (const entry of index.templates) {
    const templatePath = path.join(TEMPLATES_DIR, entry.file);
    log(`\n  ${bold(entry.name)} (${entry.id})`);

    // File existence
    if (!fs.existsSync(templatePath)) {
      fail(`File exists: ${entry.file}`);
      overallPassed = false;
      continue;
    }
    pass(`File exists: ${entry.file}`);

    // Parse JSON
    let template;
    try {
      template = JSON.parse(fs.readFileSync(templatePath, 'utf-8'));
      pass('Valid JSON');
    } catch (e) {
      fail('Valid JSON', e.message);
      overallPassed = false;
      continue;
    }

    // Schema validation
    const schemaErrors = validateAgainstSchema(template, schema);
    if (schemaErrors.length === 0) {
      pass(`Schema validation (${(template.columns || []).length} columns)`);
    } else {
      schemaErrors.forEach((e) => fail('Schema error', e));
      overallPassed = false;
    }

    // Business-logic checks
    const logicIssues = checkBusinessLogic(template);
    if (logicIssues.length === 0) {
      pass('Business-logic checks');
    } else {
      logicIssues.forEach((e) => fail('Logic error', e));
      overallPassed = false;
    }

    // Index consistency
    if (entry.id !== template.id) {
      fail('ID consistency', `Index id "${entry.id}" != template id "${template.id}"`);
      overallPassed = false;
    } else {
      pass('ID consistent with index');
    }

    if (entry.type !== template.type) {
      fail('Type consistency', `Index type "${entry.type}" != template type "${template.type}"`);
      overallPassed = false;
    } else {
      pass('Type consistent with index');
    }

    logV(`Version: ${template.version}`);
    logV(`Standard: ${(template.metadata || {}).standard || 'n/a'}`);
    logV(`Columns: ${(template.columns || []).map((c) => c.id).join(', ')}`);
    logV(`Example rows: ${(template.rows || []).length}`);
  }

  // 4. Summary
  log('');
  log(bold('─'.repeat(40)));
  if (overallPassed) {
    log(green(bold(`\n✔ All ${index.templates.length} workspace templates passed.\n`)));
    process.exit(0);
  } else {
    log(red(bold('\n✘ Some templates have issues. See above.\n')));
    process.exit(1);
  }
}

main();
