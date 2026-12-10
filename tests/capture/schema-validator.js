'use strict';
/*
 * Hand-rolled minimal JSON Schema validator for the Node tests
 * (Phase 1 B1, owner decision D4: no new dependencies).
 *
 * Supports exactly the keyword subset schemas/blueprint.schema.json
 * uses: $ref (local #/$defs/...), type (string or array), enum,
 * const, pattern, minLength, minimum, maximum, minItems, required,
 * additionalProperties (boolean or schema), items, anyOf, oneOf.
 * Annotation keywords (title, description, $schema, $id, examples,
 * default) are ignored. Any other keyword throws, so the schema can
 * never silently rely on a check this validator does not perform.
 *
 * validate(schema, value, rootSchema) -> array of error strings
 * (empty means valid). rootSchema defaults to schema.
 */

var ANNOTATION_KEYS = {
  $schema: 1, $id: 1, $defs: 1, title: 1, description: 1,
  examples: 1, default: 1
};
var SUPPORTED_KEYS = {
  $ref: 1, type: 1, enum: 1, const: 1, pattern: 1, minLength: 1,
  minimum: 1, maximum: 1, minItems: 1, required: 1, properties: 1,
  additionalProperties: 1, items: 1, anyOf: 1, oneOf: 1
};

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function resolveRef(ref, root) {
  var match = /^#\/\$defs\/(.+)$/.exec(ref);
  if (!match || !root.$defs || !root.$defs[match[1]]) {
    throw new Error('schema-validator: unsupported or missing $ref "' + ref + '"');
  }
  return root.$defs[match[1]];
}

function validate(schema, value, root, path, errors) {
  root = root || schema;
  path = path || '$';
  errors = errors || [];
  if (!schema || typeof schema !== 'object') {
    throw new Error('schema-validator: schema at ' + path + ' is not an object');
  }
  Object.keys(schema).forEach(function (key) {
    if (!SUPPORTED_KEYS[key] && !ANNOTATION_KEYS[key]) {
      throw new Error(
        'schema-validator: unsupported keyword "' + key + '" at ' + path +
        '; extend the validator deliberately or remove it from the schema');
    }
  });

  if (schema.$ref) {
    /* Sibling keywords beside $ref (description) are annotations in
     * this schema; validate against the referenced schema. */
    return validate(resolveRef(schema.$ref, root), value, root, path, errors);
  }

  if (schema.const !== undefined && value !== schema.const) {
    errors.push(path + ': expected const ' + JSON.stringify(schema.const) +
      ', got ' + JSON.stringify(value));
  }
  if (schema.enum && schema.enum.indexOf(value) === -1) {
    errors.push(path + ': ' + JSON.stringify(value) +
      ' is not one of ' + JSON.stringify(schema.enum));
  }
  if (schema.type) {
    var types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (types.indexOf(typeOf(value)) === -1) {
      errors.push(path + ': expected type ' + types.join('|') +
        ', got ' + typeOf(value));
      return errors; /* deeper checks would only add noise */
    }
  }
  if (schema.pattern && typeof value === 'string' &&
      !new RegExp(schema.pattern).test(value)) {
    errors.push(path + ': ' + JSON.stringify(value) +
      ' does not match pattern ' + schema.pattern);
  }
  if (schema.minLength !== undefined && typeof value === 'string' &&
      value.length < schema.minLength) {
    errors.push(path + ': shorter than minLength ' + schema.minLength);
  }
  if (schema.minimum !== undefined && typeof value === 'number' &&
      value < schema.minimum) {
    errors.push(path + ': below minimum ' + schema.minimum);
  }
  if (schema.maximum !== undefined && typeof value === 'number' &&
      value > schema.maximum) {
    errors.push(path + ': above maximum ' + schema.maximum);
  }
  if (schema.minItems !== undefined && Array.isArray(value) &&
      value.length < schema.minItems) {
    errors.push(path + ': fewer than minItems ' + schema.minItems);
  }

  if (schema.anyOf) {
    var anyOk = schema.anyOf.some(function (sub) {
      return validate(sub, value, root, path, []).length === 0;
    });
    if (!anyOk) errors.push(path + ': matches none of anyOf');
  }
  if (schema.oneOf) {
    var matches = schema.oneOf.filter(function (sub) {
      return validate(sub, value, root, path, []).length === 0;
    }).length;
    if (matches !== 1) {
      errors.push(path + ': matches ' + matches + ' of oneOf, expected 1');
    }
  }

  if (typeOf(value) === 'object') {
    (schema.required || []).forEach(function (key) {
      if (!(key in value)) errors.push(path + ': missing required "' + key + '"');
    });
    var properties = schema.properties || {};
    Object.keys(value).forEach(function (key) {
      if (properties[key]) {
        validate(properties[key], value[key], root, path + '.' + key, errors);
      } else if (schema.additionalProperties === false) {
        errors.push(path + ': additional property "' + key + '" not allowed');
      } else if (schema.additionalProperties &&
                 typeof schema.additionalProperties === 'object') {
        validate(schema.additionalProperties, value[key], root,
          path + '.' + key, errors);
      }
    });
  }
  if (Array.isArray(value) && schema.items) {
    value.forEach(function (item, i) {
      validate(schema.items, item, root, path + '[' + i + ']', errors);
    });
  }
  return errors;
}

module.exports = { validate: validate };
