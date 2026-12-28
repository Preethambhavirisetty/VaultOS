import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { client } from "../../lib/client";
export function ImportStatement({ onSaved }: { onSaved: () => void }) {
  const form = useForm<{ account: string; file: FileList }>();
  const task = useMutation({
    mutationFn: async ({
      account,
      file,
    }: {
      account: string;
      file: FileList;
    }) => {
      const source = file[0];
      if (!source || source.size > 2000000)
        throw new Error("Choose a CSV or OFX file under 2 MB.");
      await client.POST("/api/banking/import", {
        body: {
          account,
          format: source.name.toLowerCase().endsWith(".ofx") ? "ofx" : "csv",
          content: await source.text(),
        },
      });
    },
    onSuccess: () => {
      form.reset();
      onSaved();
    },
  });
  return (
    <details>
      <summary>Import a statement</summary>
      <form onSubmit={form.handleSubmit((v) => task.mutate(v))}>
        <label>
          Account nickname
          <input required {...form.register("account")} />
        </label>
        <label>
          USD CSV or OFX
          <input
            type="file"
            required
            accept=".csv,.ofx"
            {...form.register("file")}
          />
        </label>
        <small>
          CSV columns: id, date, name, amount. Use positive deposits and
          negative purchases. Import older statements here to extend your transaction history.
        </small>
        <button disabled={task.isPending}>Import</button>
        {task.error && <p role="alert">{task.error.message}</p>}
        {task.isSuccess && <p role="status">Statement imported.</p>}
      </form>
    </details>
  );
}
