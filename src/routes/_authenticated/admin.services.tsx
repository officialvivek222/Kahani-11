import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { newId, useAdmin } from "@/components/admin/store";
import { aBtn, aField, PageTitle, Table, Td, Toggle } from "@/components/admin/ui";
import { contentSchemas, firstZodErrors } from "@/lib/studio-schemas";
import type { AddOn } from "@/types";

export const Route = createFileRoute("/_authenticated/admin/services")({
  head: () => ({
    meta: [
      { title: "Services — Kahani Studio" },
      { name: "description", content: "Manage services for Kahani Studio." },
      { property: "og:title", content: "Services — Kahani Studio" },
      { property: "og:description", content: "Manage services for Kahani Studio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Page,
});

function parseAddOnForm(name: string, description: string, priceRaw: string) {
  const num = priceRaw.trim() === "" ? Number.NaN : Number(priceRaw);
  return contentSchemas.addOns.safeParse({
    id: "preview-id",
    name,
    description,
    price: num,
    active: true,
  });
}

function ServiceRow({
  item,
  onSave,
  onRemove,
}: {
  item: AddOn;
  onSave: (updated: AddOn) => void;
  onRemove: (id: string) => void;
}) {
  const [name, setName] = useState(item.name);
  const [desc, setDesc] = useState(item.description);
  const [priceRaw, setPriceRaw] = useState(String(item.price));

  useEffect(() => {
    setName(item.name);
    setDesc(item.description);
    setPriceRaw(String(item.price));
  }, [item.name, item.description, item.price]);

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed.length < 3) {
      toast.error("Name must be at least 3 characters.");
      setName(item.name);
      return;
    }
    if (trimmed !== item.name) {
      onSave({ ...item, name: trimmed });
    }
  };

  const commitDesc = () => {
    const trimmed = desc.trim();
    if (trimmed.length < 5) {
      toast.error("Description must be at least 5 characters.");
      setDesc(item.description);
      return;
    }
    if (trimmed !== item.description) {
      onSave({ ...item, description: trimmed });
    }
  };

  const commitPrice = () => {
    const num = Number(priceRaw);
    if (!Number.isInteger(num) || num <= 0) {
      toast.error("Price must be a whole number greater than 0.");
      setPriceRaw(String(item.price));
      return;
    }
    if (num !== item.price) {
      onSave({ ...item, price: num });
    }
  };

  return (
    <tr>
      <Td>
        <input
          aria-label={`Service name for ${item.name}`}
          className={aField + " font-medium"}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </Td>
      <Td>
        <input
          aria-label={`Description for ${item.name}`}
          className={aField}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          onBlur={commitDesc}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </Td>
      <Td>
        <input
          type="number"
          min={1}
          step={1}
          aria-label={`Price for ${item.name}`}
          className={aField + " max-w-[130px]"}
          value={priceRaw}
          onChange={(e) => setPriceRaw(e.target.value)}
          onBlur={commitPrice}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </Td>
      <Td>
        <Toggle label="Active" on={item.active} onChange={(v) => onSave({ ...item, active: v })} />
      </Td>
      <Td className="text-right">
        <button
          aria-label="Delete"
          onClick={() => confirm(`Delete ${item.name}?`) && onRemove(item.id)}
          className="p-2 text-destructive"
        >
          <Trash2 size={15} />
        </button>
      </Td>
    </tr>
  );
}

function Page() {
  const { addOns } = useAdmin();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceRaw, setPriceRaw] = useState("");
  const [touched, setTouched] = useState<{
    name?: boolean;
    description?: boolean;
    price?: boolean;
  }>({});

  const parsed = parseAddOnForm(name, description, priceRaw);
  const validationErrors = parsed.success
    ? {}
    : (firstZodErrors(parsed.error) as Partial<Record<"name" | "description" | "price", string>>);
  const isValid = parsed.success;

  return (
    <>
      <PageTitle title="Additional Services" sub="Add-ons offered in the quotation tool" />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTouched({ name: true, description: true, price: true });
          const res = contentSchemas.addOns.safeParse({
            id: newId("a"),
            name,
            price: priceRaw.trim() === "" ? Number.NaN : Number(priceRaw),
            description,
            active: true,
          });
          if (!res.success) return;
          addOns.upsert(res.data);
          setName("");
          setDescription("");
          setPriceRaw("");
          setTouched({});
        }}
        className="mb-6 flex flex-wrap items-start gap-3"
      >
        <div className="min-w-[180px] max-w-[220px]">
          <input
            aria-label="Service name"
            placeholder="Service name (min 3 chars)"
            className={aField}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, name: true }))}
          />
          {touched.name && validationErrors.name && (
            <p className="mt-1 text-xs text-destructive">{validationErrors.name}</p>
          )}
        </div>
        <div className="min-w-[220px] max-w-xs flex-1">
          <input
            aria-label="Service description"
            placeholder="Short description (min 5 chars)"
            className={aField}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, description: true }))}
          />
          {touched.description && validationErrors.description && (
            <p className="mt-1 text-xs text-destructive">{validationErrors.description}</p>
          )}
        </div>
        <div className="max-w-[160px]">
          <input
            type="number"
            min={1}
            step={1}
            aria-label="Service price"
            placeholder="Price (₹)"
            className={aField}
            value={priceRaw}
            onChange={(e) => setPriceRaw(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, price: true }))}
          />
          {touched.price && validationErrors.price && (
            <p className="mt-1 text-xs text-destructive">{validationErrors.price}</p>
          )}
        </div>
        <button type="submit" disabled={!isValid} className={aBtn()}>
          <Plus size={16} />
          Add
        </button>
      </form>
      <Table head={["Service", "Description", "Price (₹)", "Active", ""]}>
        {addOns.items.map((a) => (
          <ServiceRow
            key={a.id}
            item={a}
            onSave={(updated) => addOns.upsert(updated)}
            onRemove={(id) => addOns.remove(id)}
          />
        ))}
      </Table>
    </>
  );
}
