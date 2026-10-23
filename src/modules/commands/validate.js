// Checks a command's input against its definition (commands/definitions.js), before the command runs: the part of JSON
// schema the definitions use (type, enum, anyOf, properties, required, additionalProperties: false, items, minItems /
// maxItems, minimum / maximum, pattern). Returns null when the input is valid, otherwise one message naming the property,
// what it has to be and what was given, as the assistant (phase 1) and a script's author will read it. Pure: checked in
// node.
import { getCommandDefinition, COMMAND_NAMES } from '@/modules/commands/definitions'

const COLOR_PATTERN = '^#[0-9a-fA-F]{6}$'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const matchesType = (type, value) => {
    switch(type) {
        case 'null': return value === null
        case 'array': return Array.isArray(value)
        case 'object': return isObject(value)
        case 'integer': return Number.isInteger(value)
        case 'number': return typeof value === 'number' && Number.isFinite(value)
        case 'string': return typeof value === 'string'
        case 'boolean': return typeof value === 'boolean'
        default: return true
    }
}

const shown = (value) => {
    const text = JSON.stringify(value)
    if(text === undefined) return String(value)
    return text.length > 60 ? `${text.slice(0, 57)}...` : text
}

const TYPE_NAMES = {
    null: 'null',
    array: 'a list',
    object: 'an object',
    integer: 'a whole number',
    number: 'a number',
    string: 'a text',
    boolean: 'true or false'
}

// what a schema accepts, in words
const expected = (schema) => {
    if(schema.anyOf) return schema.anyOf.map(expected).join(' or ')
    if(schema.enum) return `one of ${schema.enum.map(item => `"${item}"`).join(', ')}`
    if(schema.pattern === COLOR_PATTERN) return 'a colour "#rrggbb"'
    let text = TYPE_NAMES[schema.type] || 'a value'
    const min = schema.minimum
    const max = schema.maximum
    if(min !== undefined && max !== undefined) text += ` from ${min} to ${max}`
    else if(min !== undefined) text += ` of at least ${min}`
    else if(max !== undefined) text += ` of at most ${max}`
    return text
}

const named = (path) => path ? `"${path}"` : 'The input'

const check = (schema, value, path) => {
    if(schema.anyOf) {
        if(schema.anyOf.some(option => check(option, value, path) === null)) return null
        // one option of the right type: its own, more precise, message (e.g. a number out of range)
        const typed = schema.anyOf.filter(option => !option.type || matchesType(option.type, value))
        if(typed.length === 1) return check(typed[0], value, path)
        return `${named(path)} must be ${expected(schema)} (got ${shown(value)})`
    }
    if(schema.type && !matchesType(schema.type, value)) return `${named(path)} must be ${expected(schema)} (got ${shown(value)})`
    if(schema.enum && !schema.enum.includes(value)) return `${named(path)} must be ${expected(schema)} (got ${shown(value)})`
    if(typeof value === 'number') {
        if((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum)) {
            return `${named(path)} must be ${expected(schema)} (got ${shown(value)})`
        }
    }
    if(typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) {
        return `${named(path)} must be ${expected(schema)} (got ${shown(value)})`
    }
    if(Array.isArray(value)) {
        if(schema.minItems !== undefined && value.length < schema.minItems) return `${named(path)} must have at least ${schema.minItems} items (got ${value.length})`
        if(schema.maxItems !== undefined && value.length > schema.maxItems) return `${named(path)} must have at most ${schema.maxItems} items (got ${value.length})`
        if(schema.items) {
            for(let i = 0; i < value.length; i++) {
                const error = check(schema.items, value[i], `${path}[${i}]`)
                if(error) return error
            }
        }
    }
    if(isObject(value) && (schema.properties || schema.required)) {
        const properties = schema.properties || {}
        const prefix = path ? `${path}.` : ''
        for(const key of schema.required || []) {
            if(value[key] === undefined) return `"${prefix}${key}" is required`
        }
        if(schema.additionalProperties === false) {
            const unknown = Object.keys(value).find(key => !(key in properties))
            if(unknown !== undefined) {
                const known = Object.keys(properties)
                return `Unknown property "${prefix}${unknown}"${known.length ? ` (it can have: ${known.join(', ')})` : ' (it takes none)'}`
            }
        }
        for(const [key, sub] of Object.entries(properties)) {
            if(value[key] === undefined) continue
            const error = check(sub, value[key], `${prefix}${key}`)
            if(error) return error
        }
    }
    return null
}

export const validateInput = (schema, value) => check(schema, value, '')

// a command by name and its input: null, or why it cannot run
export const validateCommand = (name, input) => {
    const definition = getCommandDefinition(name)
    if(!definition) return `Unknown command "${name}". The commands are: ${COMMAND_NAMES.join(', ')}.`
    const error = validateInput(definition.input_schema, input === undefined ? {} : input)
    return error ? `${name}: ${error}` : null
}
