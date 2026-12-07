# Kit do overlay (cópia presa a um commit)

Copiado de [Next-Party/overlay](https://github.com/Next-Party/overlay) no commit `2e07e887e70a4f53747a914e3538a8fc4df97d2f`. Não edite aqui:
mude no repositório do overlay e copie de novo com

    node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>

- `src/`: `packages/kit/src` sem os testes (o manifesto, o protocolo e o SDK das páginas, `painel.ts`);
- `manifesto.schema.json`: o formato do manifesto;
- `temas/eve/`: o tema do EVE, a fonte das cores de todas as páginas.
