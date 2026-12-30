import { fieldProps } from '../../../shared/forms/field-props.js';
import FieldError from '../../../shared/ui/feedback/field-error.jsx';

/** Whole-number field of the forms of this tab, with its error next to it. */
export default function NumberField({
  field,
  label,
  limits,
  value,
  onChange,
  errors,
  idFor,
  disabled,
}) {
  return (
    <div>
      <label htmlFor={idFor(field)}>{label}</label>
      <input
        {...fieldProps(field, errors, idFor)}
        type="number"
        inputMode="numeric"
        min={limits.min}
        max={limits.max}
        step={1}
        value={value}
        onChange={onChange}
        disabled={disabled}
        required
      />
      <FieldError id={`${idFor(field)}-error`} error={errors[field]} />
    </div>
  );
}
