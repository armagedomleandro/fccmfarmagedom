import Image from "next/image";
import { cx } from "@/utils/cx";

/**
 * The two championship marks live on an ink plate because both PNGs were
 * drawn for dark backgrounds. Always-dark surface, independent of the theme.
 */
export function BrandPlate({ compact = false, className, priority = false }: { compact?: boolean; className?: string; priority?: boolean }) {
  return (
    <span className={cx("brand-plate", className)}>
      <Image src="/assets/fccmf.png" alt="FCCMF" width={744} height={296} priority={priority} />
      {!compact && (
        <>
          <span className="brand-divider" aria-hidden />
          <Image src="/assets/armageddon.png" alt="Armageddon" width={877} height={298} priority={priority} />
        </>
      )}
    </span>
  );
}
