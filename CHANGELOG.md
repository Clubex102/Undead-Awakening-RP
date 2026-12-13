# Changelog

Todas las versiones relevantes de Undead Awakening.

## [4.5.0] - 2026-12-12

### Localización completa
- Se añaden los 5 ficheros de idioma del Resource Pack: `en_US`, `es_ES`, `es_MX`, `pt_BR` y `pt_PT`.
  - `es_ES` es la traducción base; `es_MX`, `pt_BR` y `pt_PT` son adaptaciones regionales, no copias.
  - Los 5 ficheros `.lang` mantienen el mismo conjunto de claves (Bedrock no hace *fallback* a `en_US`).
- `texts/languages.json` declara los 5 idiomas.
- Todos los textos visibles del pack (raids, armas,infectión, caracol, nombres de ítems y entidades) se resuelven ahora desde estas tablas, en el idioma que tenga configurado cada jugador.
- El repertorio del caracol crece de 15 a **40 líneas** en 5 categorías (`lore`, `humor`, `ref`, `tips` y `self`), con 300 claves en paridad entre los 5 idiomas.

### Correcciones
- **Custom blocks**: se añade el `blocks.json` de la raíz del Resource Pack. El pack definía `blocks/snail_block.json` pero no el fichero raíz que registra los custom blocks, como sí hacen el resto de packs con bloques personalizados.
- **Sonidos**: se consolida la definición de sonidos en `sounds/sound_definitions.json` y `sounds/entity_sounds.json`, y se elimina el `sounds.json` obsoleto de la raíz que mezclaba dos formatos incompatibles y provocaba errores de carga.
  - Se recuperan las definiciones de sonido de entidad que solo existían en el fichero obsoleto.
  - `mob.pillager.step` y `mob.pillager.celebrate` apuntaban a sonidos inexistentes; ahora apuntan a sonidos reales.
- **Cañón de mano**: se añade el sonido de recarga `reload4` para el modo aceite, con la duración adecuada para su tiempo de recarga.

### Mantenimiento
- Versión del manifiesto actualizada a `4.5.0` y renombrada de "Undead Awakening 4.0" a "Undead Awakening 4.5".

[4.5.0]: https://github.com/Clubex102/Undead-Awakening-RP/releases/tag/v4.5.0
