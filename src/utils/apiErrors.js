// Backend errors look like: { error: { code, message, details: [{ field, message }] } }

export function getErrorCode(error) {
  return error?.response?.data?.error?.code ?? (error?.response ? 'http_error' : 'network_error');
}

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  const apiMessage = error.response?.data?.error?.message;
  if (apiMessage) return apiMessage;
  if (!error.response) return "Can't reach Tripzy right now. Check your connection and try again.";
  return fallback;
}

/** Map backend field validation errors to { fieldName: message }. */
export function getFieldErrors(error) {
  const details = error?.response?.data?.error?.details ?? [];
  return details.reduce((acc, detail) => {
    if (detail.field && !acc[detail.field]) acc[detail.field] = detail.message;
    return acc;
  }, {});
}

/** Serialisable error payload for Redux (axios errors are not serialisable). */
export function toSerializableError(error) {
  return {
    code: getErrorCode(error),
    message: getErrorMessage(error),
    fieldErrors: getFieldErrors(error),
    status: error?.response?.status ?? null,
  };
}
