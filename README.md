# DocsBee

## Form validation

The [control matrix](voicedocs/docs/validation-controls.md) indexes the JSX control declarations. The API validation matrix in the backend repository indexes request and query fields. The frontend inventory contains 315 control and component declarations in 63 files. There are 36 application form declarations plus one underlying HTML form in the shared wrapper. Conditional renderings and repeated rows can produce several instances at runtime.

For a native control, use ValidatedForm with ValidatedControl around one input, textarea or select. AuthField, PasswordField and OtpField use the same context. Declare required, type, length, step and pattern on the control. Use data-confirm with the related password ID. Give a control its payload name or data-field attribute and pass the output of getApiFieldErrors as serverErrors. The shared form validates on blur and on submit, rechecks errors during correction, links feedback with aria-describedby and focuses the first invalid field. Return the promise from the submit handler so the pending lock covers the request. Keep the existing busy guard for actions started outside submit handlers.

RecordForm, ChargeForm, RecordPaymentForm, template editors and the case wizard use their existing state and domain rules. Extend src/lib/formValidation.js for shared rules. Keep nested paths intact, including array indices. Translate initial charges with initialPaymentErrors. Evaluate dynamic fields with templateFieldError and use the schema key when displaying preview and API issues. Check all custom fields before the write, open the affected step or details panel and focus after controls are enabled. Preserve the draft until the write succeeds.

For transport errors, use getApiErrorMessage. Add stable type mappings to src/lib/errorMessages.js and keep response text, rejected values and credentials out of field feedback. Retain an alert for errors without a matching control. Test pure rules in tests/formValidation.test.mjs and dynamic rows in tests/templateCompatibility.test.mjs. Run npm test, npm run lint and npm run build from voicedocs. In a browser check blur, keyboard submission, simultaneous issues, correction, retry and repeated clicks.

### Verification and remaining work

Node ran 68 tests successfully, including password confirmation, optional values, whitespace, amounts, nested errors, unsafe API payloads and template repeaters. ESLint and the production build completed. Headless Chrome exercised login validation and a local shared form with a simulated asynchronous write and structured server feedback. End-to-end tests against live identity, billing, document storage and provider accounts remain pending. Some filter controls, specialized editors, conditional actions and modal controls use their original feedback. The matrix lists areas for additional workflow checks.
