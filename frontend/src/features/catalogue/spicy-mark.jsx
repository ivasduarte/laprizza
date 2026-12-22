import { useTranslation } from 'react-i18next';
import { isSpicy } from './spicy.js';

/**
 * Chilli pepper next to the name of a product whose description says it is spicy. The icon is
 * an image with an accessible name ("Spicy" / "Picante"); nothing is rendered otherwise.
 */
export default function SpicyMark({ description }) {
  const { t } = useTranslation();
  if (!isSpicy(description)) return null;
  const label = t('catalogue.tags.spicy');
  return (
    <span className="spicy-mark" role="img" aria-label={label} title={label}>
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M14.6 7.2c3.4.2 5.6 2.7 5.2 6.1-.5 4.6-5.6 8.1-12.1 8.6-1.5.1-2.1-.9-1.1-1.7 3.9-3.1 5.3-6.4 5.6-10.3.1-1.6 1-2.8 2.4-2.7z"
          fill="#d93a26"
        />
        <path
          d="M13.4 7.6c-.9-1.4-1-3-.1-4.6M13.3 3c1.4.1 2.5.7 3.1 1.8"
          fill="none"
          stroke="#3f8a3a"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M10.6 12.6c.1-1.4.6-2.4 1.6-2.9"
          fill="none"
          stroke="#fff"
          strokeOpacity=".55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
