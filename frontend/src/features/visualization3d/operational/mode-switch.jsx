import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import ReplanAction from '../plan/replan-action.jsx';
import { KitchenMode, needsReplanning } from './operational-mode.js';
import './operational.css';

/**
 * BCK17: demonstration or operational mode. Shown only to users who can record progress; everyone
 * sees the current mode in the playback panel.
 */
export default function ModeSwitch({ mode, unavailable, onChange }) {
  const { t } = useTranslation();
  const id = useId();
  const operational = mode === KitchenMode.OPERATIONAL;

  const option = (value, disabled = false) => (
    <label className="kitchen-mode-option">
      <input
        type="radio"
        name={`${id}-mode`}
        value={value}
        checked={mode === value}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={() => onChange(value)}
      />
      {t(`kitchenConfig.viewer.operational.mode.${value}`)}
    </label>
  );

  return (
    <fieldset className="kitchen-mode" data-testid="kitchen-mode">
      <legend>{t('kitchenConfig.viewer.operational.modeLabel')}</legend>
      {option(KitchenMode.DEMONSTRATION)}
      {option(KitchenMode.OPERATIONAL, Boolean(unavailable) && !operational)}
      <p id={`${id}-hint`} className="kitchen-mode-hint" role="status">
        {unavailable
          ? t(`kitchenConfig.viewer.operational.unavailable.${unavailable}`)
          : t(`kitchenConfig.viewer.operational.hint.${mode}`)}
      </p>
      {needsReplanning(unavailable) && <ReplanAction />}
    </fieldset>
  );
}
