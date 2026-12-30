import { formatTemplateValue } from './templateFieldValues'

function ScalarInput({ field, value, onChange, required, errorId }) {
  const common = { 'aria-invalid': Boolean(errorId), 'aria-describedby': errorId, value: value ?? '', onChange: event => onChange(event.target.value), 'aria-required': required }
  if (field.field_type === 'boolean') {
    return <select {...common} value={value == null ? '' : String(value)}
      onChange={event => onChange(event.target.value === '' ? null : event.target.value === 'true')}>
      <option value="">Not provided</option><option value="true">Yes</option><option value="false">No</option>
    </select>
  }
  if (field.field_type === 'select') {
    return <select {...common}><option value="">Not provided</option>
      {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  }
  if (field.field_type === 'multiselect') {
    return <select {...common} multiple value={Array.isArray(value) ? value : []}
      onChange={event => onChange(Array.from(event.target.selectedOptions, option => option.value))}>
      {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  }
  if (field.field_type === 'textarea' || field.field_type === 'address') {
    return <textarea {...common} maxLength={field.field_type === 'textarea' ? 20000 : 2000}/>
  }
  if (field.field_type === 'integer') {
    return <input {...common} type="number" step="1" min={-Number.MAX_SAFE_INTEGER} max={Number.MAX_SAFE_INTEGER}
      onChange={event => onChange(event.target.value === '' ? null : Number(event.target.value))}/>
  }
  if (field.field_type === 'date') {
    const display = formatTemplateValue(field, value)
    return <><input {...common} type="date"/>{display && display !== value && <small>{display}</small>}</>
  }
  return <input {...common} type="text" inputMode={field.field_type === 'decimal' ? 'decimal' : undefined}
    maxLength={field.key === 'client.occupation' ? 150 : 2000}/>
}

function FieldLabel({ field, required }) {
  let indicator = field.required ? ' *' : ' (optional)'
  if (!field.required && required) indicator = ' (required for current answers)'
  else if (!field.required && field.required_when?.length) indicator = ' (optional for current answers)'
  return <>{field.label}{indicator}</>
}

export default function TemplateFieldInput({ field, value, onChange, required, editable, readOnlyMessage, error, nested={} }) {
  const errorId = error ? 'validation-' + field.key : undefined
  const message = error && <small role="alert" id={errorId} className="validation-field-error">{error}</small>
  if (field.field_type !== 'repeater' || !editable) {
    return <label><FieldLabel field={field} required={required}/>
      {editable ? <ScalarInput errorId={errorId} field={field} value={value} onChange={onChange} required={required}/> : <small>{readOnlyMessage}</small>}{message}
    </label>
  }

  const rows = Array.isArray(value) ? value : []
  const min = field.min_items ?? 0
  const max = field.max_items ?? Infinity
  return <fieldset className="legal-repeater-field">
    <legend><FieldLabel field={field} required={required}/></legend>
    {message}
    {rows.map((row, index) => <fieldset key={index}>
      <legend>{field.label} #{index + 1}</legend>
      {field.item_fields.map(item => {
        const path = field.key + '.' + index + '.' + item.key
        const issue = nested[path] || nested['template.values.' + path]
        const feedback = 'validation-' + path
        return <label key={item.key}>
        {item.label}{item.required ? ' *' : ''}
        <ScalarInput errorId={issue ? feedback : errorId} field={item} value={row?.[item.key]} required={item.required}
          onChange={next => onChange(rows.map((entry, i) => i === index ? {...entry, [item.key]: next} : entry))}/>
        {issue && <small id={feedback} role="alert" className="validation-field-error">{issue}</small>}
        {item.help_text && <small>{item.help_text}</small>}
      </label>})}
      <button type="button" aria-label={'Remove ' + field.label + ' entry ' + (index + 1)}
        disabled={rows.length <= min} onClick={() => onChange(rows.filter((_, i) => i !== index))}>Remove</button>
    </fieldset>)}
    <button type="button" disabled={rows.length >= max} onClick={() => onChange([...rows, {}])}>Add {field.label}</button>
  </fieldset>
}
