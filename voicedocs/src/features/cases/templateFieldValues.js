export function isEmptyTemplateValue(value) {
  return value == null || (typeof value === 'string' && !value.trim()) ||
    (Array.isArray(value) && value.length === 0)
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year > 0 && day > 0 && day <= monthLengths[month - 1]
}

function conditionValue(field, value) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null
  const text = typeof value === 'string' ? value.trim() : null
  switch (field.field_type) {
    case 'boolean':
      return typeof value === 'boolean' ? value : undefined
    case 'integer': {
      const integer = Number.isSafeInteger(value) ? String(value) : text
      return /^-?\d{1,18}$/.test(integer ?? '') ? BigInt(integer) : undefined
    }
    case 'decimal': {
      const decimal = typeof value === 'number' ? String(value) : text
      if (!decimal || decimal.length > 64) return undefined
      const parts = /^(-?)(\d+)(\.\d{1,6})?$/.exec(decimal)
      if (!parts) return undefined
      const whole = parts[2].replace(/^0+(?=\d)/, '')
      return whole.length <= 18 ? parts[1] + whole + (parts[3] ?? '') : undefined
    }
    case 'date':
      return isIsoDate(value) ? value : undefined
    case 'select':
      return field.options?.some(option => option.value === text) ? text : undefined
    case 'text':
    case 'textarea':
    case 'address':
      return text !== null && text.length <= (field.field_type === 'textarea' ? 20000 : 2000) ? text : undefined
    default:
      return undefined
  }
}

export function isTemplateFieldRequired(field, values, fieldsByKey, serverRequired = false) {
  if (field.required) return true
  if (!field.required_when?.length) return serverRequired
  return field.required_when.some(rule => {
    const source = fieldsByKey.get(rule.field)
    if (!source) return serverRequired
    const value = conditionValue(source, values[rule.field])
    if (value === undefined) return false
    if (rule.operator === 'is_empty') return value === null
    if (rule.operator === 'is_not_empty') return value !== null
    const expected = conditionValue(source, rule.value)
    if (expected == null) return false
    if (rule.operator === 'equals') return value === expected
    return rule.operator === 'not_equals' && value !== null && value !== expected
  })
}

export function templateFieldError(field, value) {
  if (field.field_type === 'repeater') {
    if (value != null && !Array.isArray(value)) return 'Enter a list of entries for ' + field.label
    const rows = Array.isArray(value) ? value : []
    if (rows.length < (field.min_items ?? 0) || rows.length > (field.max_items ?? Infinity)) {
      return 'Check the number of entries for ' + field.label
    }
    for (const [index, row] of rows.entries()) {
      for (const item of field.item_fields) {
        if (item.required && isEmptyTemplateValue(row?.[item.key])) {
          return item.label + ' is required in ' + field.label + ' entry ' + (index + 1)
        }
        const error = templateFieldError(item, row?.[item.key])
        if (error) return error + ' in ' + field.label + ' entry ' + (index + 1)
      }
    }
  }
  if (isEmptyTemplateValue(value)) return null
  if (field.field_type === 'integer' && conditionValue(field, value) === undefined) {
    return 'Enter a valid integer for ' + field.label
  }
  if (field.field_type === 'decimal' && conditionValue(field, value) === undefined) {
    return 'Enter a valid decimal for ' + field.label
  }
  if (field.field_type === 'date' && !isIsoDate(value)) return 'Enter a valid date for ' + field.label
  return null
}

export function formatTemplateValue(field, value) {
  if (isEmptyTemplateValue(value)) return ''
  if (field.field_type === 'boolean') return value === true ? 'Yes' : value === false ? 'No' : ''
  if (field.field_type === 'select') return field.options?.find(option => option.value === value)?.label ?? String(value)
  if (field.field_type === 'multiselect' && Array.isArray(value)) {
    return value.map(item => field.options?.find(option => option.value === item)?.label ?? item).join(', ')
  }
  if (field.field_type === 'date' && field.date_format === 'DD-MM-YYYY' && isIsoDate(value)) {
    return value.split('-').reverse().join('-')
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

export function summarizeRepeater(field, value) {
  if (!Array.isArray(value)) return []
  return value.map(row => field.item_fields.map(item => {
    const text = formatTemplateValue(item, row?.[item.key])
    return text ? item.label + ': ' + text : ''
  }).filter(Boolean).join(' · '))
}
