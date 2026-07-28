import { MessageCircle } from "lucide-react";

export default function WhatsAppButton({ phone, message = "", onClick }) {
  function handleClick() {
    if (onClick) return onClick();
    const url = `https://wa.me/${phone?.replace(/[^\d]/g, "")}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <button
      onClick={handleClick}
      title="WhatsApp"
      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#dcfce7] text-[#15803d] hover:opacity-80"
    >
      <MessageCircle size={16} />
    </button>
  );
}
