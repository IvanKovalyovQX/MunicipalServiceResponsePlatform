import { useId, type ReactNode, type Ref } from 'react';
import styles from './form.module.css';
import { Icon } from './icon.tsx';
import { revealField } from './reveal-focus.ts';

interface FieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
}

/** Links the hint and the error to the control; `data-invalid` is where the focus goes. */
function useField({ hint, error }: FieldProps) {
  const id = useId();
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return {
    id,
    control: {
      id,
      'aria-describedby': ids || undefined,
      'aria-invalid': error ? true : undefined,
      'data-invalid': error ? true : undefined,
    },
  };
}

function Notes({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.fieldError}>
          {error}
        </p>
      )}
    </>
  );
}

export interface TextFieldProps extends FieldProps {
  readonly name: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly type?: 'text' | 'email' | 'password' | 'date';
  readonly autoComplete?: string;
  readonly inputMode?: 'numeric' | 'text';
  readonly optional?: boolean;
  readonly multiline?: boolean;
  /** Height of a multiline field in lines. */
  readonly rows?: number;
  /** Of the text, when it is not the language of the page. */
  readonly lang?: string;
  /** For moving the focus here. Not for a multiline field. */
  readonly inputRef?: Ref<HTMLInputElement>;
}

export function TextField(props: TextFieldProps) {
  const { label, hint, error, name, value, onChange, type = 'text', inputRef } = props;
  const { id, control } = useField(props);
  const shared = {
    ...control,
    name,
    value,
    required: !props.optional,
    lang: props.lang,
    autoComplete: props.autoComplete ?? 'off',
    className: styles.input,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {props.multiline ? (
        <textarea
          {...shared}
          rows={props.rows ?? 4}
          onFocus={({ currentTarget }) => revealField(currentTarget)}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          ref={inputRef}
          type={type}
          // Otherwise a year can get a fifth digit.
          max={type === 'date' ? '9999-12-31' : undefined}
          inputMode={props.inputMode}
          autoCapitalize={type === 'text' ? undefined : 'none'}
          spellCheck={type === 'text' ? undefined : false}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <Notes id={id} hint={hint} error={error} />
    </div>
  );
}

export interface Option {
  readonly value: string;
  readonly label: string;
  /** Of the label, when it is not the language of the page. Only for a select. */
  readonly lang?: string;
}

export interface SelectFieldProps extends FieldProps {
  readonly name: string;
  readonly value: string;
  readonly options: readonly Option[];
  /** Shown while nothing is chosen. Without it the options contain one for that. */
  readonly placeholder?: string;
  readonly onChange: (value: string) => void;
}

export function SelectField(props: SelectFieldProps) {
  const { label, hint, error, name, value, options, placeholder, onChange } = props;
  const { id, control } = useField(props);
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.select}>
        <select
          {...control}
          className={styles.input}
          name={name}
          value={value}
          required={placeholder !== undefined}
          onChange={(event) => onChange(event.target.value)}
        >
          {placeholder !== undefined && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value} lang={option.lang}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevron" />
      </div>
      <Notes id={id} hint={hint} error={error} />
    </div>
  );
}

export interface CheckboxProps extends FieldProps {
  readonly name: string;
  readonly checked: boolean;
  readonly optional?: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function Checkbox(props: CheckboxProps) {
  const { label, hint, error, name, checked, onChange } = props;
  const { id, control } = useField(props);
  return (
    <div className={styles.field}>
      <label className={styles.check}>
        <input
          {...control}
          type="checkbox"
          name={name}
          checked={checked}
          required={!props.optional}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{label}</span>
      </label>
      <Notes id={id} hint={hint} error={error} />
    </div>
  );
}

export interface CheckboxGroupProps extends FieldProps {
  readonly name: string;
  readonly options: readonly Option[];
  readonly values: readonly string[];
  readonly onChange: (values: string[]) => void;
  /** Shown instead of the options, for example while they are loading. */
  readonly children?: ReactNode;
}

export function CheckboxGroup(props: CheckboxGroupProps) {
  const { label, hint, error, name, options, values, onChange, children } = props;
  const { id, control } = useField(props);
  return (
    <fieldset className={styles.group} aria-describedby={control['aria-describedby']}>
      <legend>{label}</legend>
      <Notes id={id} hint={hint} error={error} />
      {children ?? (
        <div className={styles.options}>
          {options.map(({ value, label: text }, index) => (
            <label key={value} className={styles.check}>
              <input
                type="checkbox"
                name={name}
                value={value}
                checked={values.includes(value)}
                aria-describedby={index === 0 && error ? `${id}-error` : undefined}
                data-invalid={index === 0 && error ? true : undefined}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...values, value]
                      : values.filter((other) => other !== value),
                  )
                }
              />
              <span>{text}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

export interface RadioOption extends Option {
  /** More about the option, for example what belongs to it. */
  readonly note?: string;
}

export interface RadioGroupProps extends FieldProps {
  readonly name: string;
  readonly options: readonly RadioOption[];
  /** Empty while nothing is chosen. */
  readonly value: string;
  /** Not possible now. The page says why. */
  readonly disabled?: boolean;
  /** Short options beside each other. */
  readonly inline?: boolean;
  /** Long options: each is a row with its own edge. */
  readonly rows?: boolean;
  readonly onChange: (value: string) => void;
}

export function RadioGroup(props: RadioGroupProps) {
  const { label, hint, error, name, options, value, disabled, inline, rows, onChange } = props;
  const { id, control } = useField(props);
  return (
    <fieldset
      className={styles.group}
      disabled={disabled}
      aria-describedby={control['aria-describedby']}
    >
      <legend>{label}</legend>
      <Notes id={id} hint={hint} error={error} />
      <div className={inline ? styles.inline : rows ? styles.rows : styles.choices}>
        {options.map(({ value: option, label: text, note }, index) => (
          <label
            key={option}
            className={`${styles.check} ${rows && option === value ? styles.chosen : ''}`}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              required
              aria-describedby={index === 0 && error ? `${id}-error` : undefined}
              data-invalid={index === 0 && error ? true : undefined}
              onChange={() => onChange(option)}
            />
            <span>
              {text}
              {note && <span className={styles.note}> {note}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
