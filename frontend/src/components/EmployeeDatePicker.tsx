import { DatePicker } from 'antd';
import dayjs from 'dayjs';

const DATE_FORMAT = 'YYYY-MM-DD';

interface EmployeeDatePickerProps {
  id: string;
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  allowClear?: boolean;
  placeholder?: string;
}

export function EmployeeDatePicker({ value, onChange, ...props }: EmployeeDatePickerProps) {
  return (
    <DatePicker
      {...props}
      value={value ? dayjs(value) : null}
      format={DATE_FORMAT}
      onChange={(date) => onChange(date?.format(DATE_FORMAT) ?? '')}
      onKeyDown={(event) => {
        // Enter confirms the typed date without submitting the surrounding form.
        if (event.key === 'Enter') event.preventDefault();
      }}
    />
  );
}
