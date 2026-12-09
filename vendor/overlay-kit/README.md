# Kit do overlay (cópia presa a um commit)

Copiado de [Next-Party/overlay](https://github.com/Next-Party/overlay) no commit `d00b20c96eb2656b7e82a0058927471fd6555ffc`. Não edite aqui:
mude no repositório do overlay e copie de novo com

    node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>

- `src/`: `packages/kit/src` sem os testes (o manifesto, o protocolo e o SDK das páginas, `painel.ts`);
- `manifesto.schema.json`: o formato do manifesto;
- `temas/eve/`: o tema do EVE, a fonte das cores de todas as páginas.
