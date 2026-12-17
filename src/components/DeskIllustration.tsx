interface DeskIllustrationProps {
  className?: string;
}

export function DeskIllustration({ className = 'w-32 h-24' }: DeskIllustrationProps) {
  return (
    <svg
      viewBox="0 0 180 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle geometric backdrop shapes */}
      <circle cx="132" cy="48" r="34" fill="#ffffff" fillOpacity="0.26" />
      <rect x="26" y="88" width="132" height="8" rx="4" fill="#212849" />
      <rect x="38" y="96" width="6" height="18" rx="2" fill="#212849" />
      <rect x="138" y="96" width="6" height="18" rx="2" fill="#212849" />

      {/* Ledger document card floating left */}
      <rect x="18" y="22" width="46" height="54" rx="8" fill="#ffffff" />
      <rect x="25" y="31" width="18" height="4" rx="2" fill="#212849" />
      <rect x="25" y="40" width="32" height="3.5" rx="1.75" fill="#d6d9f5" />
      <rect x="25" y="48" width="26" height="3.5" rx="1.75" fill="#d6d9f5" />
      <rect x="25" y="57" width="14" height="11" rx="3" fill="#b8ecec" />
      <rect x="42" y="57" width="15" height="11" rx="3" fill="#f4b9c6" />

      {/* Desk laptop */}
      <path
        d="M66 64C66 60.6863 68.6863 58 72 58H112C115.314 58 118 60.6863 118 64V88H66V64Z"
        fill="#212849"
      />
      <rect x="71" y="63" width="42" height="20" rx="2.5" fill="#eef1fb" />
      {/* Mini bars inside laptop screen */}
      <rect x="77" y="73" width="5" height="7" rx="1.5" fill="#212849" />
      <rect x="85" y="69" width="5" height="11" rx="1.5" fill="#f2c744" />
      <rect x="93" y="71" width="5" height="9" rx="1.5" fill="#212849" />
      <rect x="101" y="66" width="5" height="14" rx="1.5" fill="#e85a6b" />

      {/* Seated operator silhouette / character */}
      <circle cx="136" cy="37" r="11" fill="#212849" />
      <path
        d="M119 66C119 56.6112 126.611 49 136 49C145.389 49 153 56.6112 153 66V88H119V66Z"
        fill="#2c3459"
      />
      <path
        d="M126 67L112 76"
        stroke="#2c3459"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Accent coffee mug */}
      <rect x="46" y="76" width="12" height="12" rx="2.5" fill="#e85a6b" />
      <path
        d="M58 79H60.5C61.8807 79 63 80.1193 63 81.5C63 82.8807 61.8807 84 60.5 84H58"
        stroke="#e85a6b"
        strokeWidth="2"
      />
    </svg>
  );
}
