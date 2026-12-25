export const INNRESERVAA_LOGO_URL =
  '/src/assets/images/logo_innreservaa_monogram_1797866190930.jpg';

interface BrandLogoProps {
  /** 'light' frames the navy crest cleanly on light surfaces; 'dark' adds a subtle gold hairline on dark surfaces. */
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
};

export function BrandLogo({ variant = 'light', size = 'md', className = '' }: BrandLogoProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden select-none rounded-lg bg-[#0B1B3A] shadow-sm ${
        SIZE_CLASSES[size]
      } ${
        variant === 'dark' ? 'ring-1 ring-[#C49635]/55' : 'ring-1 ring-[#2C2017]/20'
      } ${className}`}
      aria-hidden="true"
    >
      <img
        src={INNRESERVAA_LOGO_URL}
        alt=""
        className="w-full h-full object-cover scale-[1.45]"
      />
    </span>
  );
}
