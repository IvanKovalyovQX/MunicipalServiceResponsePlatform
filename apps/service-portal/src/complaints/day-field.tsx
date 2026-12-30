import { TextField } from '@msrp/ui';
import { useState } from 'react';

export interface DayFieldProps {
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error?: string | undefined;
  readonly hidden: boolean;
}

/** The first digits of a year give a date too: 0002, 0020, 0202, 2026. */
const isTyping = (value: string) => value.startsWith('0');

/**
 * A day of a filter (PRT-01). The field keeps what is typed until it is left: a date that is
 * written into it meanwhile makes the browser forget the digits so far.
 */
export function DayField({ value, onChange, hidden, ...field }: DayFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div
      hidden={hidden}
      onBlur={() => {
        if (typed !== null && typed !== value) onChange(typed);
        setTyped(null);
      }}
    >
      <TextField
        {...field}
        optional
        type="date"
        value={typed ?? value}
        onChange={(next) => {
          setTyped(next);
          if (!isTyping(next)) onChange(next);
        }}
      />
    </div>
  );
}
