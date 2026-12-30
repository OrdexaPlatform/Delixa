import React, { useState } from 'react';

interface DateFieldProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  id?: string;
  min?: string;
  max?: string;
  title?: string;
}

/**
 * Date input that speaks Arabic. The browser draws "mm/dd/yyyy" inside a native
 * date input whatever the page language is, so the field shows an Arabic
 * placeholder until it is focused and only then becomes a real date picker.
 */
export const DateField: React.FC<DateFieldProps> = ({ value, onChange, className, id, min, max, title }) => {
  const [picking, setPicking] = useState(false);

  if (picking) {
    return (
      <input
        type="date"
        id={id}
        value={value}
        min={min}
        max={max}
        title={title}
        className={className}
        autoFocus
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setPicking(false)}
      />
    );
  }

  return (
    <input
      type="text"
      id={id}
      readOnly
      value={value}
      title={title}
      placeholder="يوم / شهر / سنة"
      className={className}
      onFocus={() => setPicking(true)}
      onClick={() => setPicking(true)}
    />
  );
};
