import whatsappLogo from "@/assets/whatsapp-logo.png";

/** Renders the official WhatsApp logo mark for admin client communication actions. */
export function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return (
    <img
      src={whatsappLogo}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className="shrink-0 object-contain"
    />
  );
}
