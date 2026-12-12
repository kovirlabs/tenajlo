import type { Repository } from "../bindings";
import { useRepoStore } from "../stores/repoStore";
import { useT } from "../i18n";

export function MissingRepository({ repo }: { repo: Repository }) {
  const remove = useRepoStore((s) => s.remove);
  const { t, tx } = useT();
  return (
    <main className="centered">
      <div className="empty">
        <h1>{t("missingRepository.title", { name: repo.name })}</h1>
        <p>{tx("missingRepository.message", { path: <code>{repo.path}</code> })}</p>
        <button type="button" onClick={() => void remove(repo.id)}>
          {t("missingRepository.remove")}
        </button>
      </div>
    </main>
  );
}
