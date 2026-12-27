"use client";

import { useState, type ComponentType, type ReactNode, type Ref } from "react";
import { FieldError as AriaFieldError } from "react-aria-components";
import { InputBase, TextField, type TextFieldProps } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { HintText, hintTextClassName } from "@/components/base/input/hint-text";
import { Select, SelectItem } from "@/components/base/select/select";
import { Checkbox, type CheckboxProps } from "@/components/base/checkbox/checkbox";
import { cx } from "@/utils/cx";

/** Shared field shell for every BoardUI Input (see styles/brand.css). */
export const FIELD_SHELL = "brand-field";
export const FIELD_SHELL_LG = "brand-field brand-field-lg";

type IconComponent = ComponentType<{
  className?: string;
  "aria-hidden"?: boolean | "false" | "true";
}>;

export interface FieldProps
  extends Omit<TextFieldProps, "className" | "children" | "placeholder" | "label" | "fieldClassName" | "inputClassName"> {
  label?: ReactNode;
  hint?: ReactNode;
  errorMessage?: ReactNode;
  tooltip?: boolean | string;
  placeholder?: string;
  leadingIcon?: IconComponent;
  trailingIcon?: IconComponent;
  trailingAddon?: ReactNode;
  fieldClassName?: string;
  className?: string;
  /** Shown with the required marker; also enables native `required` validation. */
  required?: boolean;
  /** Native attributes forwarded to the visible <input>. */
  min?: number | string;
  max?: number | string;
  step?: number | string;
  autoCapitalize?: string;
  inputRef?: Ref<HTMLInputElement>;
  groupRef?: Ref<HTMLDivElement>;
}

/**
 * BoardUI field composition (TextField + Label + InputBase) tuned for the app's
 * server-action forms: 44px shell, label above, reserved error text, and native
 * `required` / `min` / `max` / `step` attributes on the visible input.
 */
export function Field({
  label,
  hint,
  errorMessage,
  tooltip,
  placeholder,
  leadingIcon,
  trailingIcon,
  trailingAddon,
  fieldClassName,
  className,
  required,
  isRequired,
  min,
  max,
  step,
  autoCapitalize,
  inputRef,
  groupRef,
  validationBehavior = "native",
  ...textFieldProps
}: FieldProps) {
  const need = Boolean(required || isRequired);
  return (
    <TextField
      {...textFieldProps}
      isRequired={need}
      validationBehavior={validationBehavior}
      className={cx("w-full gap-1.5", className)}
    >
      {({ isRequired: showsRequired, isInvalid }) => (
        <>
          {label ? (
            <Label isRequired={showsRequired} isInvalid={isInvalid} tooltip={tooltip}>
              {label}
            </Label>
          ) : null}
          <InputBase
            ref={inputRef}
            groupRef={groupRef}
            placeholder={placeholder}
            leadingIcon={leadingIcon}
            trailingIcon={trailingIcon}
            trailingAddon={trailingAddon}
            fieldClassName={cx(FIELD_SHELL, fieldClassName)}
            required={required}
            min={min}
            max={max}
            step={step}
            autoCapitalize={autoCapitalize}
            aria-label={textFieldProps["aria-label"]}
          />
          {isInvalid && errorMessage != null ? (
            <AriaFieldError className={hintTextClassName(true)}>{errorMessage}</AriaFieldError>
          ) : hint ? (
            <HintText isInvalid={isInvalid}>{hint}</HintText>
          ) : null}
        </>
      )}
    </TextField>
  );
}

export type SelectOption = { value: string; label: string; disabled?: boolean };

export interface SelectFieldProps {
  label: string;
  name: string;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  hint?: string;
}

/**
 * BoardUI Select wired for server-action forms: the selected key is mirrored
 * by React Aria's hidden native select (name/required/disabled) so FormData
 * receives exactly the same values as a native <select>.
 */
export function SelectField({
  label,
  name,
  options,
  value,
  defaultValue = "",
  onChange,
  placeholder = "Selecione",
  required,
  disabled,
  className,
  hint,
}: SelectFieldProps) {
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const selected = controlled ? value : internal;
  const selectedKey = selected === "" ? null : selected;

  return (
    <div className={cx("grid min-w-0 gap-1.5", className)}>
      <Select
        label={label}
        name={name}
        validationBehavior="native"
        selectedKey={selectedKey}
        onSelectionChange={(key) => {
          const next = key === null ? "" : String(key);
          if (!controlled) setInternal(next);
          onChange?.(next);
        }}
        isRequired={required}
        isDisabled={disabled}
        placeholder={placeholder}
        className="w-full gap-1.5"
        triggerClassName="h-11 w-full rounded-xl border-border-button-default bg-background-primary-default px-3 py-2 text-body-regular shadow-none"
        popoverClassName="[&_.bui-select-list]:max-h-72"
        variant="comfortable"
      >
        {options.map((option) => (
          <SelectItem key={option.value} id={option.value} isDisabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </Select>
      {hint ? <p className="m-0 px-0.5 text-caption-1-medium text-text-secondary">{hint}</p> : null}
    </div>
  );
}

/** BoardUI Checkbox styled as a 44px touch row. */
export function CheckField({ className, children, ...props }: Omit<CheckboxProps, "children"> & { children: ReactNode }) {
  return (
    <Checkbox
      {...props}
      className={(state) => cx("check-row", typeof className === "function" ? className(state) : className)}
    >
      {children}
    </Checkbox>
  );
}

/** Static group label matching BoardUI's field labels (used above custom groups). */
export function GroupLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <Label htmlFor={htmlFor} className="text-body-medium text-text-primary">
      {children}
    </Label>
  );
}
