import { useCallback, useState } from 'react';

/**
 * Minimal form state with per-field validators.
 * validators: { field: (value, allValues) => string | null }
 * Errors show after a field is touched, or for every field after submit.
 */
export function useForm(initialValues, validators = {}) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const validateField = useCallback(
    (name, nextValues) => (validators[name] ? validators[name](nextValues[name], nextValues) : null),
    [validators],
  );

  const setValue = useCallback(
    (name, value) => {
      const next = { ...values, [name]: value };
      setValues(next);
      setErrors((prevErrors) => {
        const updated = { ...prevErrors };
        if (touched[name] || prevErrors[name]) updated[name] = validateField(name, next);
        // Re-validate dependants (e.g. confirm password) once they show an error.
        Object.keys(validators).forEach((other) => {
          if (other !== name && prevErrors[other]) updated[other] = validateField(other, next);
        });
        return updated;
      });
    },
    [values, touched, validateField, validators],
  );

  const bind = (name) => ({
    name,
    value: values[name],
    onChange: (event) => setValue(name, event.target.value),
    onBlur: () => {
      // Leaving an untouched, empty field is not an error yet ("required" shows on
      // submit). This also avoids layout shift that would swallow clicks on
      // nearby links when an autofocused field loses focus.
      if (!values[name] && !errors[name]) return;
      setTouched((prev) => ({ ...prev, [name]: true }));
      setErrors((prev) => ({ ...prev, [name]: validateField(name, values) }));
    },
    error: errors[name] || undefined,
  });

  /** Validate everything; returns true when the form is valid. */
  const validate = () => {
    const nextErrors = {};
    Object.keys(validators).forEach((name) => {
      nextErrors[name] = validateField(name, values);
    });
    setErrors(nextErrors);
    setTouched(Object.fromEntries(Object.keys(validators).map((name) => [name, true])));
    return Object.values(nextErrors).every((error) => !error);
  };

  /** Apply server-side field errors ({ field: message }). */
  const setServerErrors = (fieldErrors, fieldMap = {}) => {
    const mapped = {};
    Object.entries(fieldErrors || {}).forEach(([field, message]) => {
      mapped[fieldMap[field] ?? field] = message;
    });
    setErrors((prev) => ({ ...prev, ...mapped }));
  };

  const reset = (next = initialValues) => {
    setValues(next);
    setErrors({});
    setTouched({});
  };

  return { values, errors, bind, setValue, validate, setServerErrors, reset };
}
