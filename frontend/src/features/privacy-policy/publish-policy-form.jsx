import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { usePostPrivacyPolicyVersions } from '../../api/generated/privacy-policy/privacy-policy';
import { invalidateResource } from '../../shared/api/invalidate.js';
import { confirmStore } from '../../shared/feedback/confirm-store.js';
import { useSubmit } from '../../shared/forms/use-submit.js';
import { useFieldErrors } from '../../shared/forms/use-field-errors.js';
import { fieldProps, makeIdFor } from '../../shared/forms/field-props.js';
import {
  hasErrors,
  maxLength,
  required,
  validateForm,
} from '../../shared/forms/validators.js';
import FieldError from '../../shared/ui/feedback/field-error.jsx';
import FormErrors from '../../shared/ui/feedback/form-errors.jsx';
import Spinner from '../../shared/ui/feedback/spinner.jsx';

const LANGUAGES = ['en', 'pt'];
const TEXT_RULES = [required(), maxLength(40000)];
const SCHEMA = { 'content.en': TEXT_RULES, 'content.pt': TEXT_RULES };
const idFor = makeIdFor('privacy-policy');

/** GDP04: publishes the next version. It starts from the current text; that version is kept. */
export default function PublishPolicyForm({ current, onPublished, onCancel }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const formRef = useRef(null);
  // Fixed when the form opens: a version published meanwhile is refused with 409, not hidden.
  const [basedOnVersion] = useState(current?.version ?? 0);
  const [values, setValues] = useState({
    'content.en': current?.content.en ?? '',
    'content.pt': current?.content.pt ?? '',
  });
  const { submit, submitting, error } = useSubmit();
  const { errors, setErrors, fromApi, clearField } = useFieldErrors(formRef);
  const publish = usePostPrivacyPolicyVersions();

  const handleSubmit = async (event) => {
    event.preventDefault();
    const clientErrors = validateForm(values, SCHEMA);
    setErrors(clientErrors);
    if (hasErrors(clientErrors)) return;

    const confirmed = await confirmStore.request({
      titleKey: 'privacyPolicy.publish',
      messageKey: 'privacyPolicy.confirm',
      params: { version: basedOnVersion + 1 },
      confirmKey: 'privacyPolicy.publish',
    });
    if (!confirmed) return;

    const data = {
      basedOnVersion,
      content: { en: values['content.en'], pt: values['content.pt'] },
    };
    const result = await submit(() => publish.mutateAsync({ data }), {
      successKey: 'privacyPolicy.published',
      successParams: { version: basedOnVersion + 1 },
    });
    if (result.ok) {
      await invalidateResource(queryClient, '/privacy-policy');
      onPublished();
    } else if (result.error) {
      fromApi(result.error);
    }
  };

  const conflict = error?.kind === 'conflict';
  const labels = {
    'content.en': t('privacyPolicy.textEn'),
    'content.pt': t('privacyPolicy.textPt'),
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="entity-card entity-form policy-form"
      noValidate
      aria-busy={submitting}
    >
      <h2>{t('privacyPolicy.newVersion')}</h2>
      <p className="entity-hint">{t('privacyPolicy.formHint')}</p>

      <FormErrors
        errors={errors}
        error={conflict ? null : error}
        labels={labels}
        idFor={idFor}
      />
      {conflict && (
        <p className="message message-error" role="alert">
          {t('privacyPolicy.conflict')}
        </p>
      )}

      {LANGUAGES.map((language) => {
        const field = `content.${language}`;
        return (
          <div key={field}>
            <label htmlFor={idFor(field)}>{labels[field]} *</label>
            <textarea
              rows={16}
              lang={language}
              value={values[field]}
              required
              onChange={(event) => {
                const { value } = event.target;
                setValues((previous) => ({ ...previous, [field]: value }));
                clearField(field);
              }}
              {...fieldProps(field, errors, idFor)}
            />
            <FieldError id={`${idFor(field)}-error`} error={errors[field]} />
          </div>
        );
      })}

      <div className="entity-actions entity-form-actions">
        <button
          type="button"
          className="secondary"
          onClick={onCancel}
          disabled={submitting}
        >
          {t('entity.cancel')}
        </button>
        <button type="submit" disabled={submitting}>
          {submitting && <Spinner />}
          {t('privacyPolicy.publish')}
        </button>
      </div>
    </form>
  );
}
