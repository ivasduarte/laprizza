import { useTranslation } from 'react-i18next';
import { catalogLabelKey } from './floor-plan-catalog.js';

/** Text of the floor plan for an element: its catalogue name, or its id. */
export function useElementLabel() {
  const { t } = useTranslation();
  return (element) => {
    const key = catalogLabelKey(element);
    return key ? t(key) : element.id;
  };
}
