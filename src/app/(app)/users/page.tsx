"use client";

import { useState } from "react";
import { Badge, Button, card, Field, inputClass, Modal, PageHeader, td, th } from "@/components/ui";
import { isOpen } from "@/lib/sales";
import { manageUser, useData } from "@/lib/store";
import { ROLES, type Data, type User } from "@/lib/types";

export default function UsersPage() {
  const data = useData()!;
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const isManager = data.users.find((u) => u.id === data.sessionId)?.role === "Sales Manager";

  return (
    <>
      <PageHeader title="User Management" subtitle={`${data.users.filter((u) => u.active).length} active of ${data.users.length} users`}>
        {isManager && <Button onClick={() => setEditing("new")}>+ New user</Button>}
      </PageHeader>

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[40rem]">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Role</th>
              <th className={th}>Open leads</th>
              <th className={th}>Status</th>
              {isManager && <th className={`${th} text-right`}>Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className={td}>
                  <p className="font-medium">
                    {u.name}
                    {u.id === data.sessionId && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}
                  </p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                  <p className="text-xs text-slate-500">{u.phone}</p>
                </td>
                <td className={td}>{u.role}</td>
                <td className={td}>{data.leads.filter((l) => l.ownerId === u.id && isOpen(l)).length}</td>
                <td className={td}>
                  <Badge tone={u.active ? "green" : "slate"}>{u.active ? "Active" : "Inactive"}</Badge>
                  <p className="mt-1 text-xs text-slate-500">{u.hasLogin ? "Can sign in" : "No login yet"}</p>
                </td>
                {isManager && (
                  <td className={`${td} text-right whitespace-nowrap`}>
                    <button type="button" onClick={() => setEditing(u)} className="cursor-pointer text-brand-700 hover:underline">
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(u)}
                      disabled={u.id === data.sessionId}
                      title={u.id === data.sessionId ? "You cannot delete your own account" : undefined}
                      className="ml-3 cursor-pointer text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-300 disabled:no-underline"
                    >
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && <UserForm data={data} user={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteUser data={data} user={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}

function UserForm({ data, user, onClose }: { data: Data; user?: User; onClose: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSelf = user?.id === data.sessionId;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const problem = await manageUser({
      action: "save",
      id: user?.id,
      name: String(f.get("name")).trim(),
      email: String(f.get("email")).trim(),
      phone: String(f.get("phone")).trim(),
      // Your own role and status are locked so you cannot lock yourself out.
      role: isSelf ? user!.role : (f.get("role") as User["role"]),
      active: isSelf ? true : f.get("active") === "true",
      password: String(f.get("password")),
    });
    setBusy(false);
    if (problem) return setError(problem);
    onClose();
  }

  return (
    <Modal title={user ? "Edit user" : "New user"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name *">
          <input name="name" required pattern=".*\S.*" defaultValue={user?.name} className={inputClass} />
        </Field>
        <Field label="Email *">
          <input name="email" type="email" required defaultValue={user?.email} className={inputClass} />
        </Field>
        <Field label="Phone">
          <input name="phone" defaultValue={user?.phone} className={inputClass} />
        </Field>
        <Field label="Role">
          <select name="role" defaultValue={user?.role ?? "Sales Executive"} disabled={isSelf} className={inputClass}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select name="active" defaultValue={String(user?.active ?? true)} disabled={isSelf} className={inputClass}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </Field>
        <Field label={user?.hasLogin ? "New password" : "Password"} className="sm:col-span-2">
          <input
            name="password"
            type="password"
            minLength={8}
            autoComplete="new-password"
            placeholder={user?.hasLogin ? "Leave empty to keep the current one" : "Leave empty if they should not sign in yet"}
            className={inputClass}
          />
        </Field>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>{user ? "Save changes" : "Create user"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteUser({ data, user, onClose }: { data: Data; user: User; onClose: () => void }) {
  const owned = data.leads.filter((l) => l.ownerId === user.id).length;
  const others = data.users.filter((u) => u.id !== user.id && u.active);
  const [heir, setHeir] = useState(data.sessionId!);
  const [error, setError] = useState("");

  return (
    <Modal title="Delete user" onClose={onClose}>
      <p className="text-sm text-slate-600">
        Delete <strong>{user.name}</strong>? This cannot be undone.
      </p>
      {owned > 0 && (
        <Field label={`Move their ${owned} lead${owned === 1 ? "" : "s"} to`} className="mt-4">
          <select value={heir} onChange={(e) => setHeir(e.target.value)} className={inputClass}>
            {others.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={async () => {
            const problem = await manageUser({ action: "delete", id: user.id, heirId: heir });
            if (problem) return setError(problem);
            onClose();
          }}
        >
          Delete user
        </Button>
      </div>
    </Modal>
  );
}
