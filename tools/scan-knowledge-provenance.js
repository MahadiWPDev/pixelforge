'use strict';
/*
 * PixelForge Phase 3 Group O1, extended Phase 4 Group L2
 * and Phase 5 Group K2:
 * provenance scan over knowledge data and translation text.
 *
 * Purpose: repeatable, read-only check that the runtime knowledge
 * files, the hand-written knowledge base, the mapper decision and
 * addon catalogues, the Phase 3 documents, and (Phase 4 L2) the
 * CSS translation text and catalogues (css-translation.js, the
 * prompt gap-block and summary wording in prompt-generator.js,
 * the CSS QA wording in capture-qa.js, the popup and pill CSS
 * summary line, the extension README CSS section, and the Phase 4
 * todo and close-out), and (Phase 5 K2) the asset library text
 * (asset-library.js classification, provenance, destination,
 * manifest, download-safety and QA wording, the prompt Asset
 * Mapping wording, the popup asset panel and pill asset summary
 * line, the extension README Asset Library section, and the
 * Phase 5 todo) carry no licensed plugin code and no
 * copied documentation prose. Behaviour and
 * purpose text must stay in original words; identifiers may be
 * recorded as facts (widget names, class names, method names,
 * setting keys, selector strings, CSS class names).
 *
 * Method, and its limits, stated honestly:
 *   - Source-like syntax rules flag PHP code fragments: open tags,
 *     namespace/use declarations, class declarations, method
 *     declarations, PHP variable code, WordPress/Elementor API
 *     call syntax, and licence headers. A bare identifier mention
 *     (for example a class name or WP_Query named in a behaviour
 *     note) is a recorded fact and does not trip the scan; the
 *     same name in call or declaration syntax does.
 *   - A long-string rule flags quoted strings over 700 characters
 *     in the generated knowledge data files and the hand-written
 *     base, for human review as possible copied prose. Condensed
 *     behaviour text in the current runtime files stays well under
 *     that cap. The rule is not applied to mapper.js, whose long
 *     quoted strings are its own code (regular expressions and
 *     generated instruction text), nor to Markdown documents,
 *     whose paragraphs are this project's own writing; both are
 *     still covered by the source-like syntax rules.
 *   - The scan cannot prove originality. No plugin source is held
 *     in this repository to diff against, by design, so verbatim
 *     prose that carries no code syntax and stays under the length
 *     cap would not be caught mechanically. Originality of the
 *     behaviour and purpose wording rests on how the pack was
 *     produced (recorded in the pack identity enrichment method)
 *     plus this scan as a regression tripwire, not on this scan
 *     alone. A clean result is reported as exactly that.
 *
 * Usage: node tools/scan-knowledge-provenance.js [file ...]
 * With no arguments it scans the default O1 file set. Exit code
 * is 1 when any finding is reported, 0 when clean. Read-only:
 * it never writes to the files it scans, and it never touches
 * knowledge-pack/ or plugin/.
 */
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var LONG_STRING_CAP = 700;

var RULES = [
  { id: 'php-open-tag', re: /<\?(?:php|=)/,
    why: 'PHP open tag is source code, not a recorded fact' },
  { id: 'php-namespace-decl',
    re: /\bnamespace\s+[A-Z][\w\\]*\s*;/,
    why: 'PHP namespace declaration is source code' },
  { id: 'php-use-decl', re: /\buse\s+[A-Z][\w\\]*\s*;/,
    why: 'PHP use declaration is source code' },
  { id: 'php-class-decl',
    re: /\b(?:abstract\s+|final\s+)?class\s+[A-Z]\w*\s+(?:extends|implements)\b/,
    why: 'PHP class declaration is source code; a class name ' +
      'mentioned as a fact is allowed' },
  { id: 'php-method-decl',
    re: /\b(?:public|private|protected)\s+(?:static\s+)?function\s+\w+\s*\(/,
    why: 'PHP method declaration is source code' },
  { id: 'php-variable-code',
    re: /\$[a-zA-Z_]\w*\s*(?:->|::|=)|foreach\s*\(\s*\$|echo\s+\$/,
    why: 'PHP variable code is source code' },
  { id: 'wp-api-call',
    re: /\b(?:add_action|add_filter|esc_html__|esc_attr__|esc_html_e|esc_attr_e|get_post_meta|update_post_meta|delete_post_meta|wp_enqueue_script|wp_enqueue_style|register_widget|register_controls|add_control|add_section|start_controls_section|end_controls_section)\s*\(|\bnew\s+WP_Query\s*\(/,
    why: 'WordPress or Elementor API call syntax is source ' +
      'code; naming the API as a fact is allowed' },
  { id: 'licence-header',
    re: /Copyright\s*\(c\)|GNU General Public License|This program is free software|Plugin Name\s*:/i,
    why: 'licence or plugin header text must not be copied in' }
];

/* Default O1 file set, relative to the project root. The mapper
 * is included whole: its decision and addon catalogues live in it,
 * and scanning the whole file is stricter than scanning the
 * catalogue blocks alone. */
function defaultFiles(root) {
  root = root || ROOT;
  var knowledgeDir = path.join(root, 'extension', 'knowledge');
  var files = fs.readdirSync(knowledgeDir)
    .filter(function (name) { return /\.js$/.test(name); })
    .sort()
    .map(function (name) {
      return path.join('extension', 'knowledge', name);
    });
  files.push(path.join('extension', 'mapper.js'));
  /* Phase 4 L2: translation text and catalogues. The long-string
   * rule stays knowledge-data only: these files are this
   * project's own code and generated instruction text, like
   * mapper.js, and are covered by the source-like syntax rules. */
  files.push(path.join('extension', 'css-translation.js'));
  files.push(path.join('extension', 'prompt-generator.js'));
  files.push(path.join('extension', 'capture-qa.js'));
  files.push(path.join('extension', 'popup.js'));
  files.push(path.join('extension', 'pill', 'pill.js'));
  files.push(path.join('extension', 'README.md'));
  files.push(path.join('docs', 'target-detection.md'));
  files.push(path.join('docs', 'phase-3-closeout.md'));
  files.push(path.join('docs', 'phase-3-todo.md'));
  files.push(path.join('docs', 'phase-4-todo.md'));
  files.push(path.join('docs', 'phase-4-closeout.md'));
  /* Phase 5 K2: asset library text. Same rule split as above:
   * source-like syntax rules only, long-string rule stays
   * knowledge-data only. */
  files.push(path.join('extension', 'asset-library.js'));
  files.push(path.join('docs', 'phase-5-todo.md'));
  files.push(path.join('schemas', 'README.md'));
  return files;
}

function longStrings(text) {
  var found = [];
  var re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g;
  var match;
  while ((match = re.exec(text)) !== null) {
    var value = match[1] !== undefined ? match[1] : match[2];
    if (value.length > LONG_STRING_CAP) {
      found.push({ length: value.length,
        excerpt: value.slice(0, 80) });
    }
  }
  return found;
}

/* The long-string rule applies to knowledge data only (see the
 * method note above). */
function longStringRuleApplies(relPath) {
  var normalized = relPath.split(path.sep).join('/');
  return normalized.indexOf('extension/knowledge/') === 0;
}

function scanText(relPath, text) {
  var findings = [];
  RULES.forEach(function (rule) {
    var match = rule.re.exec(text);
    if (match) {
      findings.push({ file: relPath, rule: rule.id,
        excerpt: match[0].slice(0, 80), why: rule.why });
    }
  });
  if (longStringRuleApplies(relPath)) {
    longStrings(text).forEach(function (entry) {
      findings.push({ file: relPath,
        rule: 'long-quoted-string',
        excerpt: entry.excerpt,
        why: 'quoted string of ' + entry.length +
          ' characters exceeds the ' + LONG_STRING_CAP +
          ' character review cap for knowledge data; ' +
          'possible copied prose, needs human review' });
    });
  }
  return findings;
}

function scanFiles(relPaths, root) {
  root = root || ROOT;
  var findings = [];
  var bytes = 0;
  relPaths.forEach(function (relPath) {
    var text = fs.readFileSync(path.join(root, relPath), 'utf8');
    bytes += Buffer.byteLength(text, 'utf8');
    findings = findings.concat(scanText(relPath, text));
  });
  return { files: relPaths.slice(), bytes: bytes,
    findings: findings, clean: findings.length === 0 };
}

if (require.main === module) {
  var args = process.argv.slice(2);
  var files = args.length ? args : defaultFiles(ROOT);
  var result = scanFiles(files, ROOT);
  console.log('O1/L2/K2 provenance scan: ' + result.files.length +
    ' files, ' + result.bytes + ' bytes, ' +
    result.findings.length + ' finding(s).');
  result.findings.forEach(function (finding) {
    console.log('- ' + finding.file + ' [' + finding.rule +
      '] ' + JSON.stringify(finding.excerpt) + ': ' +
      finding.why);
  });
  if (result.clean) {
    console.log('Clean under the scan rules. This is a ' +
      'tripwire result, not proof of originality; see the ' +
      'method note in tools/scan-knowledge-provenance.js.');
  }
  process.exit(result.clean ? 0 : 1);
}

module.exports = {
  RULES: RULES,
  LONG_STRING_CAP: LONG_STRING_CAP,
  defaultFiles: defaultFiles,
  scanText: scanText,
  scanFiles: scanFiles
};
