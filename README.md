# Uvolněné termíny (slot-refill)

Rozšíření pro Medevio. Když pacient zruší termín, rozšíření ho samo nabídne pacientům, kteří můžou
přijít dřív, a prvního, kdo potvrdí, na uvolněný termín přesune. Klinika rozšíření jednou nastaví
a dál nic neoznačuje ani nepotvrzuje; rozhoduje jen pacient.

> Rozpracováno. Popis pro Medevio (co, pro koho, proč) a známá omezení doplníme před odevzdáním.

## Spuštění lokálně

Potřeba: Node 24, pnpm 11.

```bash
cd /home/pavel/Code/ai/claude/medevio-connect
cp .env.example .env.local   # doplň klíč a tajemství
pnpm install
pnpm dev                     # http://localhost:3000
pnpm verify                  # lint, typy, testy, build
```

Pojmy: `GLOSSARY.md`. Rozhodnutí: `docs/adr/`. Postup práce: `docs/features/`.
