import { ExternalLink, Phone } from "lucide-react";
import { HeaderFormat, TemplateButton, renderWithSamples } from "@/lib/templates";

interface Props {
  headerFormat: HeaderFormat;
  headerText: string;
  headerSamples: string[];
  /** Object URL for a newly picked file, or the stored image url. */
  headerImageUrl: string | null;
  body: string;
  bodySamples: string[];
  footer: string;
  buttons: TemplateButton[];
}

const now = () =>
  new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });

/** The message as WhatsApp will show it, with sample values filled in. */
export function WhatsAppPreview({
  headerFormat, headerText, headerSamples, headerImageUrl, body, bodySamples, footer, buttons,
}: Props) {
  const renderedHeader = renderWithSamples(headerText, headerSamples);
  const renderedBody = renderWithSamples(body, bodySamples);

  return (
    <div
      className="rounded-xl p-4"
      style={{
        backgroundColor: "#ECE5DD",
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23c8b89a' fill-opacity='0.15'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
      }}
    >
      <div className="mx-auto max-w-[290px]">
        <div className="overflow-hidden rounded-lg bg-white shadow-sm">
          {headerFormat === "IMAGE" && (
            <div className="aspect-[4/3] w-full bg-neutral-100">
              {headerImageUrl ? (
                <img src={headerImageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[11px] text-neutral-400">
                  Header image
                </div>
              )}
            </div>
          )}

          <div className="px-2.5 py-2">
            {headerFormat === "TEXT" && renderedHeader && (
              <p className="mb-1 whitespace-pre-wrap break-words text-[13px] font-bold text-neutral-900">
                {renderedHeader}
              </p>
            )}

            <p className="whitespace-pre-wrap break-words text-[13px] leading-snug text-neutral-800">
              {renderedBody || <span className="text-neutral-400">Your message will appear here.</span>}
            </p>

            {footer && <p className="mt-1.5 break-words text-[11px] text-neutral-500">{footer}</p>}

            <p className="mt-1 text-right text-[10px] text-neutral-400">{now()}</p>
          </div>

          {buttons.length > 0 && (
            <div className="border-t border-neutral-200">
              {buttons.map((b, i) => (
                <div
                  key={i}
                  className="flex items-center justify-center gap-1.5 border-b border-neutral-100 px-2 py-2 text-[13px] font-medium text-[#00A5F4] last:border-0"
                >
                  {b.type === "URL" && <ExternalLink className="h-[13px] w-[13px]" />}
                  {b.type === "PHONE_NUMBER" && <Phone className="h-[13px] w-[13px]" />}
                  <span className="truncate">{b.text || "Button"}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="mt-2 text-center text-[10px] text-neutral-500">
          Preview with your example values
        </p>
      </div>
    </div>
  );
}

export default WhatsAppPreview;
