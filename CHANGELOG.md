# Changelog

Todas las versiones relevantes de Undead Awakening.

## [4.6.0] - 2026-12-12

### Ragdoll de muerte (piloto)
- Nueva animación compartida `animation.corpse.*`:
  - `animation.corpse.fall_back`: el desplome (`hold_on_last_frame`) para que el cuerpo quede tendido sin parpadear a la pose base.
  - `animation.corpse.move`: capa de física al estilo Conflict Honor; inclina el torso según la velocidad (`v.corpse_flap`) y la dirección del empujón (`v.corpse_dir`).
  - `animation.corpse.rotate`: balanceo de cabeza, brazos y piernas según el giro del cuerpo (`v.yaw_speed_smooth`, suavizado con el mismo `math.lerp` que usa Conflict Honor). El canal X levanta las extremidades del suelo en vez de arrastrarlas por él.
- Las variables llegan desde el Behavior Pack por *entity properties* (`q.property('udaw:corpse_flap')`, etc.); `query.cape_flap_amount` se descarta porque es la query de la capa del jugador y siempre devuelve 0 en una entity.
- La pose final es aleatoria por cadáver (`udaw:corpse_tilt`): cada uno queda tumbado en un punto ligeramente distinto (cabeza girada, brazos con distinta apertura, cuerpo algo ladeado), sin recurrir a variantes discretas de animación.
- 3 nuevos client entities del cadáver que reutilizan geometría y textura de los zombis originales:
  - `entity/corpse_zombiecomun.entity.json` (`udaw:corpse_zombiecomun`)
  - `entity/corpse_zombie_cuirassier.entity.json` (`udaw:corpse_zombie_cuirassier`)
  - `entity/corpse_zombierange.entity.json` (`udaw:corpse_zombierange`)

### Mantenimiento
- Versión del manifiesto actualizada a `4.6.0`.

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

[4.6.0]: https://github.com/Clubex102/Undead-Awakening-RP/releases/tag/v4.6.0
[4.5.0]: https://github.com/Clubex102/Undead-Awakening-RP/releases/tag/v4.5.0
