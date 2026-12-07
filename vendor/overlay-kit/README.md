# Kit do overlay (cópia presa a um commit)

Copiado de [Next-Party/overlay](https://github.com/Next-Party/overlay) no commit `eca7011db37dd831b659ad527759ae94e599f4b4`. Não edite aqui:
mude no repositório do overlay e copie de novo com

    node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>

- `src/`: `packages/kit/src` sem os testes (o manifesto, o protocolo e o SDK das páginas, `painel.ts`);
- `manifesto.schema.json`: o formato do manifesto;
- `temas/eve/`: o tema do EVE, a fonte das cores de todas as páginas.
