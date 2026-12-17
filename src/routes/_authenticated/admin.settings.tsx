import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { useAdmin } from "@/components/admin/store";
import { aBtn, aField, Card, L, PageTitle } from "@/components/admin/ui";
import { cleanSocialUrl } from "@/config/studio";
import { firstZodErrors, getMapSrc, settingsSchema } from "@/lib/studio-schemas";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Kahani Studio" },
      { name: "description", content: "Manage settings for Kahani Studio." },
      { property: "og:title", content: "Settings — Kahani Studio" },
      { property: "og:description", content: "Manage settings for Kahani Studio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Page,
});

const fields = [
  { key: "name", label: "Studio name", type: "text" },
  { key: "logoUrl", label: "Logo URL", type: "url" },
  { key: "foundedCity", label: "Founded city", type: "text" },
  { key: "foundedYear", label: "Founding year", type: "number" },
  { key: "phone", label: "Phone number", type: "tel" },
  { key: "whatsapp", label: "WhatsApp number (12 digits starting with 91)", type: "tel" },
  { key: "email", label: "Email", type: "email" },
  { key: "address", label: "Full studio address", type: "text" },
  { key: "instagram", label: "Instagram URL", type: "url" },
  { key: "youtube", label: "YouTube URL", type: "url" },
] as const;

type FieldKey = (typeof fields)[number]["key"] | "mapEmbed";

function Page() {
  const { settings, setSettings } = useAdmin();
  const mapEmbedId = useId();
  const [f, setF] = useState(settings);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setF(settings);
  }, [settings]);

  const rawMap = f.mapEmbed?.trim() || "";
  const mapSrc = rawMap ? getMapSrc(rawMap) : null;
  const isInvalidMap = Boolean(rawMap && !mapSrc);

  const handleFieldChange = (key: FieldKey, value: string | number) => {
    setF((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  return (
    <>
      <PageTitle title="Website Settings" sub="Studio details used across the site" />
      <Card className="max-w-2xl p-6">
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;

            const candidate = {
              ...f,
              instagram: cleanSocialUrl(f.instagram || ""),
              youtube: cleanSocialUrl(f.youtube || ""),
            };
            const parsed = settingsSchema.safeParse(candidate);
            if (!parsed.success) {
              setErrors(firstZodErrors(parsed.error) as Partial<Record<FieldKey, string>>);
              toast.error("Please fix the validation errors before saving.");
              return;
            }

            setErrors({});
            const nextSettings = {
              ...f,
              ...parsed.data,
              facebook: parsed.data.facebook ?? f.facebook ?? "",
              city: parsed.data.city ?? f.city ?? "",
              foundedCity: parsed.data.foundedCity ?? "",
              foundedYear: parsed.data.foundedYear ?? "",
              mapEmbed: parsed.data.mapEmbed ?? "",
            };
            setF(nextSettings);
            setSaving(true);
            try {
              await setSettings(nextSettings);
            } catch {
              /* Error toast is shown by AdminStoreProvider */
            } finally {
              setSaving(false);
            }
          }}
        >
          {fields.map(({ key: k, label: l, type }) => (
            <div key={k} className={k === "address" ? "sm:col-span-2" : ""}>
              <L label={l}>
                <input
                  type={type}
                  inputMode={
                    k === "foundedYear" || k === "whatsapp"
                      ? "numeric"
                      : k === "phone"
                        ? "tel"
                        : undefined
                  }
                  aria-invalid={Boolean(errors[k])}
                  className={aField}
                  value={f[k] ?? ""}
                  onChange={(e) => handleFieldChange(k, e.target.value)}
                />
              </L>
              {k === "address" && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Full address, used for Get directions and the map
                </p>
              )}
              {errors[k] && (
                <p className="mt-1 text-xs font-medium text-destructive">{errors[k]}</p>
              )}
              {k === "address" && (
                <div className="mt-4 border-t border-border/60 pt-4">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={mapEmbedId}
                      className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      Google Map (embed code)
                    </label>
                    {f.mapEmbed && (
                      <button
                        type="button"
                        onClick={() => handleFieldChange("mapEmbed", "")}
                        className="text-xs text-muted-foreground underline hover:text-foreground"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <textarea
                    id={mapEmbedId}
                    rows={3}
                    aria-invalid={isInvalidMap || Boolean(errors.mapEmbed)}
                    className="mt-1.5 w-full rounded border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-bronze focus:outline-none"
                    placeholder='<iframe src="https://www.google.com/maps/embed?..." ...></iframe>'
                    value={f.mapEmbed || ""}
                    onChange={(e) => handleFieldChange("mapEmbed", e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Open Google Maps &gt; search your studio &gt; Share &gt; Embed a map &gt; Copy
                    HTML &gt; paste here.
                  </p>
                  {isInvalidMap ? (
                    <p className="mt-1.5 text-xs font-medium text-destructive">
                      This is a share link. Please use Share &gt; Embed a map &gt; Copy HTML
                      instead.
                    </p>
                  ) : (
                    errors.mapEmbed && (
                      <p className="mt-1.5 text-xs font-medium text-destructive">
                        {errors.mapEmbed}
                      </p>
                    )
                  )}
                  {mapSrc && (
                    <div className="mt-3 overflow-hidden rounded border border-border">
                      <p className="border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
                        Live Map Preview
                      </p>
                      <iframe
                        title="Google Map Preview"
                        src={mapSrc}
                        className="h-44 w-full border-0"
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          <div className="sm:col-span-2">
            <button type="submit" className={aBtn()} disabled={isInvalidMap || saving}>
              {saving ? "Saving…" : "Save settings"}
            </button>
          </div>
        </form>
      </Card>
    </>
  );
}
