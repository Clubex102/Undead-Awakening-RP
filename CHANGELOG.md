# Changelog

Todas las versiones relevantes de Undead Awakening.

## [4.6.0] - 2026-12-12

### Despues del vortice
- Caravana (`udaw:caravan`): modelo, textura del carro y animacion generados con `tools/generate-caravan.py`; la mula y el carretero usan las texturas de Minecraft. Las ruedas y las patas van con la velocidad real y el carro se inclina en las cuestas.
- Dibujos y textos del diario para la caravana y la noche en silencio, en los 5 idiomas. Papel de constructor en los creditos.

### Musica del Mariscal y creditos en el diario
- `sounds/white_limestone.ogg` (`udaw.white_limestone`), de BOBJT.
- Pestaña de creditos en el diario, con retratos a tinta de color hechos desde los modelos del equipo (de Pingu) y el caracol. Textos en los 5 idiomas.

### Ravager zombi
- Modelo y textura en `tools/zombie_ravager.bbmodel`. `tools/generate-zombie-ravager.mjs` los pasa al juego con otro esqueleto (el lomo se dobla y las patas tienen rodilla) y genera 13 animaciones en las que las pezuñas no patinan.
- Se levanta del suelo, cojea al andar, galopa al embestir, se queda viendo estrellas al chocar y cae de lado al morir (cada vez hacia un lado).
- Sonidos del ravager de Minecraft en un tono mas grave, huevo, textos en los 5 idiomas y dibujo del diario.

### El Mariscal
- 36 animaciones generadas con `tools/generate-marshal.mjs` a partir de `tools/marshal-poses.json`, y un controlador que las elige con `udaw:move`.
- Modelo y textura en `tools/marshal.bbmodel` (la misma malla del veterano con otra piel: saqueador canoso, casco, peto y casaca carmesi). `tools/generate-marshal.py` los pasa al juego y le pone el sable, el escudo, la pistola y el estandarte, en la mano o al cinto segun la fase.
- `udaw:marshal_fx`: marcas del suelo, cortes, ondas, balas, granadas, polvora ardiendo, el estandarte clavado y sus soldados. Particula `udaw:marshal_cue` para el destello del arma.
- Particulas propias sin magia: humo, mecha de la pistola y pavesas del estandarte. `udaw:undead_souls` queda para el ravager zombi.
- Voz y golpes con sonidos de saqueador; textos en los 5 idiomas.

### Zombis del mar
- Modelos, texturas y animaciones (`udaw_sea`) de Lastre, Calafate, Mina y Farolero, con sus huevos y el ragdoll de los tres que dejan cuerpo.
- Particula `lantern_glow` para el farol. El huevo del abordador usa ya su propio icono.

### Bayoneta para el arcabuz
- `geometry.udaw.arquebus_bayonet`, una textura y un icono por espada vanilla y 21 attachables en `attachables/arcabuz_bayonet/` (`tools/generate-bayonet.py`).
- Tajos hacia abajo y hacia arriba en primera y tercera persona: `animations/bayonet_combat.animation.json` (`tools/generate-bayonet-combat.mjs`).

### Alabarda: cuatro tajos a dos manos
- `animations/halberd_combat.animation.json`: arriba, abajo, izquierda y derecha, en primera y tercera persona. Las dos manos van sobre el asta y el agarre se desliza para ganar alcance.
- El cuerpo acompaña: giro de cintura y paso adelante, sumados a lo que ya hagan las piernas y la cabeza.
- Las genera `tools/generate-halberd.mjs`: no se editan a mano. Se quita `animation.udaw.halberd_attack`, que ya no se usa.

### Barco fantasma
- Usa el modelo del barco grande con texturas propias (velas rotas y cuatro fases para deshacerse), mas faroles y tripulacion. Las genera `tools/generate-ghost-ship.py`.
- Campana y crujidos de madera: grabaciones de Minecraft filtradas para que suenen lejos (`tools/generate-distant-battle.py`).

### Noches de niebla y batallas lejanas
- `fogs/mist_1` a `mist_12`: capas de la niebla, de 130 a 30 bloques de vision.
- `sounds/distant/`: 24 sonidos de batalla lejana (unos 370 KB), sin agudos y con eco. Nada sintetizado: salen de los del addon (armas, pillagers, zombis, carga del coracero y horda) y, para los golpes de metal, de los de Minecraft (yunque, tridente, golem de hierro, puerta de hierro y escudo) pasados por el mismo filtro. Los genera `tools/generate-distant-battle.py`. Van en la categoria de sonido ambiente.

### Los caidos vuelven
- Version infectada de las tres tropas: piel verde, ojos rojos, armadura oxidada y la pica partida. Texturas y modelos parten de los originales.
- Ocho animaciones comunes a las tres: quieto, andar, atacar, ultimo disparo, caer, sacudirse, levantarse y salir de la tierra.
- Placa de soldado, huevo, sonidos y textos en los 5 idiomas.

### Medico de la plaga
- Modelo con huesos, centrado, y con la tunica partida en torso y faldon para que ande bien. Maletin y frasco nuevos; el resto de la textura es la original.
- Cuatro animaciones (quieto, andar, curar y rito), huevo y nombres en los 5 idiomas.

### El jinete te observa
- Entidad de cliente `udaw:headless_watcher`: usa el modelo, la textura y las animaciones del jinete, con un tono palido para que se distinga de lejos.

### Golem zombi
- Modelo nuevo a tamaño de golem (`models/entity/zombie_golem.geo.json`), con UV de caja para editarlo en Blockbench. Reutiliza la cabeza, el zombi y la paleta de hierro de la textura original.
- 13 animaciones, huevo de aparicion, sonidos, nombres en los 5 idiomas y restos propios al morir.

### Arcabuz: recarga nueva en primera y tercera persona
- La recarga se rehace sobre los tiempos de `reload3.ogg`: destapar el frasco, verter la polvora, taparlo, meter la bala, sacar la baqueta en dos tirones, empujarla por el canon y dar los dos golpes. Cada gesto cae sobre su ruido.
- **Tercera persona**: el arma se apoya en vertical y la mano izquierda hace la recarga. En primera persona tambien se ve la mano.
- El modelo gana dos huesos, `root_item3` (bala) y `root_item4` (polvora). Los demas no cambian.
- Las tres animaciones las genera `tools/generate-arquebus-reload.mjs`: no se editan a mano. Si cambia el audio, basta con corregir la tabla `SOUND`.

### Flintlock: recarga nueva en primera y tercera persona
- La varilla sale de su funda, entra por el canon, aplasta dos veces, sale y se guarda, al ritmo de `reload2.ogg`. La mano izquierda la lleva en las dos vistas. Sigue durando 3 s.
- Las animaciones las genera `tools/generate-flintlock-reload.mjs`. Lo comun con el arcabuz esta en `tools/reload-kit.mjs`.

### Canon de mano: recargas nuevas en primera y tercera persona
- **Metralla** (9 s) y **aceite** (10,6 s) tienen cada una su animacion, al ritmo del sonido: frasco de polvora, carga, baqueta en dos tirones y dos golpes. En modo aceite se mete un taco, se guarda la baqueta y la botella encaja al final en la boca del canon.
- `reload1.ogg` y `reload4.ogg` eran el mismo audio, de 9,97 s: en metralla la recarga acababa antes de los dos golpes. Se quitan 1,2 s de silencio entre ruidos, y `reload4` suma el encaje de la botella. Las duraciones no cambian.
- El modelo gana tres huesos: `root_item3` (metralla), `root_item4` (polvora) y `root_item5` (taco).
- Las genera `tools/generate-hand-cannon-reload.mjs`.

### Arreglos
- Al recargar cualquier arma de fuego se oculta el item de la mano secundaria (escudo, botella...): en primera persona se veia estirado, porque heredaba la escala del brazo.
- **La recarga de la flintlock no se veia en algunos dispositivos**: el attachable de `flintlockgun_unusable` se declaraba para `udaw:flintlockgun`, asi que dos attachables competian por la misma arma y ganaba el ultimo en cargarse. Lo mismo pasaba con `arcabuz_unusable`.

### Sables: los 4 tajos tambien en primera persona
- En primera persona el sable **se salia de la pantalla** al atacar: los tajos giran `rightArm`, y ese mismo hueso es el que sujeta el arma delante de la camara.
- Cada tajo tiene ahora su propio recorrido en primera persona, segun el modo: ↑ cae de arriba abajo, ↓ sube de abajo arriba, ← barre de izquierda a derecha y → de derecha a izquierda. La hoja cruza la mira en el momento del impacto.
- La tercera persona no cambia. Los 4 tajos los genera `tools/generate-sable-fpp.mjs` (los recorridos estan al principio del fichero): no se editan a mano.

### Ragdoll procedural
- Se retiran las 9 caidas pre hechas y sus 7 ficheros de animacion. Cada cadaver **simula su caida en Molang**, fotograma a fotograma: pelvis, torso, cabeza, brazos y piernas son pendulos con gravedad, inercia, limites de articulacion, suelo y rozamiento. Dos muertes nunca son iguales.
- El suelo es el plano del propio cadaver: **no hay colision real con el mundo** ni coste de scripts por hueso. A los 3 s la simulacion se duerme.
- Los `entity/corpse_*.entity.json` los genera `tools/generate-ragdoll.mjs` a partir de los modelos: los ajustes (gravedad, fuerza, rozamiento...) estan al principio de ese fichero. No se editan a mano.
- Los cadaveres del pala y del TNT usan una copia del modelo (`models/entity/corpse_*.geo.json`) con el brazo izquierdo colgado del cuerpo. Los modelos vivos no cambian.

### Zombi minero
- Se anade `animation.zombieminer.climb`: el client entity la usaba al escalar, pero no existia.

### Sables: 4 modos de tajo en tercera persona
- Se añaden las 4 animaciones de tajo del sable en `animations/humanoid.custom.animation.json`. Las 4 duran lo mismo (**1,1667 s**) y todas tienen anticipacion antes de que la hoja pase:
  - `animation.humanoid.sable_tpp_up`: tajo hacia arriba (el brazo carga en el primer cuarto de segundo y golpea en el 0,50 s).
  - `animation.humanoid.sable_tpp_down`: tajo hacia abajo (impacto en el 0,30 s).
  - `animation.humanoid.sable_tpp_left`: corte de izquierda a derecha (impacto en el 0,50 s).
  - `animation.humanoid.sable_tpp_right`: corte de derecha a izquierda (impacto en el 0,60 s).
- Los huesos que usan son los del jugador (`rightArm`), igual que el resto de animaciones del sable: **no se cambia el nombre de ningun hueso**.
- El modo de tajo se muestra en el action bar **solo con la flecha** (↑ ↓ ← →), sin texto: asi no tapa los mensajes del resto del pack. Por eso **no hacen falta claves de texto** para los modos (se retiran las que se habian añadido).

### Sonidos: los zombis vuelven a hablar
- **Los 35 bancos de sonido `.fsb` del pack se convierten a `.ogg` (Vorbis)**. Hasta ahora Bedrock no los reproducia nunca: el motor solo busca ficheros `.ogg`, y `sound_definitions.json` apuntaba a rutas sin extension (`sounds/mob/zombie/say1`) que solo existian como `.fsb`. Por eso no se oia ni un grunido ni el golpe de los zombis.
  - Los `.fsb` originales (FMOD FSB5/FADPCM) se decodifican con `vgmstream` y se re-codifican a OGG/Vorbis **mono 44100 Hz**, con el **mismo nombre base**, de modo que ninguna ruta de `sound_definitions.json` cambia.
  - El pico de cada fichero se normaliza al 0,99 si venia clippings (los ADPCM de FMOD pueden pasarse de 1,0) y se comprueba la cabecera `OggS` de cada salida: **los 49 `.ogg` del pack son OGG validos**.
- **4 ficheros que decian ser `.ogg` no lo eran**: `death.ogg`, `hurt1.ogg` y `woodbreak.ogg` eran bancos FSB5 **renombrados** a `.ogg`, y `cuirassier_charge (1).ogg` era un MP3 renombrado. Todos se han convertido a OGG Vorbis de verdad.
- **Voz para los dos zombis que estaban mudos**: `udaw:zombie_fisher` y `udaw:zombie_boarder` no tenian entrada en `entity_sounds.json` ni `minecraft:ambient_sound_interval` en su entidad, asi que no gritaban, se quejaban ni sonaban al morir.
- **El audio estaba bien, pero los zombis seguian mudos: el fichero estaba en el sitio equivocado**. `entity_sounds.json` vivia en `RP/sounds/`, junto a `sound_definitions.json`, y Bedrock solo lee el fichero de sonidos de entidad desde **la raiz del Resource Pack**. Con el audio convertido a `.ogg` pero el mapa de eventos sin leer, el motor no tenia con que asociar el grunido, el golpe ni la muerte a cada zombi.
  - El fichero se mueve a **`RP/sounds.json`** (raiz del pack), con `format_version` y las 16 entidades y sus eventos `ambient`, `hurt`, `death` y `step`. Las rutas y los identificadores de sonido no cambian.
- **Mas variedad donde ya habia sonido**: el grunido usa `say1..say3`, la muerte `death..death3`, el golpe `hurt1..hurt4` y las pisadas `step1..step5` (antes `step3` estaba duplicado y `step4` no se usaba nunca).
- **Los sonidos de infeccion que estaban muertos pasan a estar cableados**: `remedy`, `unfect` y `woodbreak`/`wood1..wood4` tenian su audio convertido pero ninguna definicion de sonido, asi que no se podian reproducir. Ahora tienen entrada en `sound_definitions.json` (`udaw.zombie.remedy`, `udaw.zombie.unfect`, `udaw.zombie.woodbreak`).

### Ragdoll de muerte (piloto)
- Nueva animación compartida `animation.corpse.*`:
  - `animation.corpse.fall_back`: el desplome (`hold_on_last_frame`) para que el cuerpo quede tendido sin parpadear a la pose base.
  - `animation.corpse.move`: capa de física al estilo Conflict Honor; inclina el torso según la velocidad (`v.corpse_flap_eff`) y la dirección del empujón (`v.corpse_dir`).
  - `animation.corpse.rotate`: las extremidades (cabeza, brazos, piernas) **arrastran** según la velocidad y la dirección del empujón y, además, se balancean con el giro del cuerpo (`v.yaw_speed_smooth`). El canal X las levanta del suelo en vez de dejarlas pegadas a él.
- **9 variantes de caída** en `animations/corpse_ragdoll.animation.json` (todas `hold_on_last_frame`):
  - `fall_back` (la original, de espaldas), `fall_forward` (de frente), `fall_side_left`, `fall_side_right`, `fall_back_twist` (de espaldas con giro del torso), `fall_forward_curl` (enrollado hacia delante), `fall_back_propped` (apoyado de lado) y `fall_back_limp` (caída de bruces lenta).
  - Los offsets de posición del hueso `waist` están calculados sobre la geometría real (pivote en y=12, 16 unidades = 1 bloque): las caídas laterales llevan además offset en X para que el cuerpo quede centrado sobre la entidad y no medio bloque a un lado.
- La variante se elige **en el propio client entity** con entradas condicionales en `scripts.animate` (`{ "nombre": "condicion" }`), según `v.corpse_variant`, que llega del Behavior Pack por *entity property* (`udaw:corpse_variant`, 1..9). Si la property no ha llegado todavía, el corpse usa `fall_back`.
  - La variante se fija en el primer frame en que llega (`v.variant_locked`) para que no cambie a media caída.
  - Se descartó el *animation controller* `controller.animation.corpse.fall`: en Bedrock el campo `animations` de un estado debe ser un **array**, y al escribirlo como objeto el controller no cargaba y el corpse se quedaba en la pose por defecto (validado contra el schema oficial de Mojang/Blockception).
- Las capas físicas se **suman** a la pose de desplome (Bedrock suma las animaciones por canal), así que el cuerpo se tumba y encima reacciona a la física.
- El suavizado usa `math.max(q.delta_time, 0.05)`: en los client entities `query.delta_time` devuelve 0 y el `math.lerp` se quedaba congelado, dejando las extremidades clavadas en la pose del desplome.
- La velocidad se suaviza con una variable que **sube rápido y baja despacio** (`v.corpse_flap_smooth`): al frenar, el cuerpo se relaja poco a poco en la pose en la que quedó en lugar de resetearse de golpe.
- Las variables llegan desde el Behavior Pack por *entity properties* (`q.property('udaw:corpse_flap')`, etc.); `query.cape_flap_amount` se descarta porque es la query de la capa del jugador y siempre devuelve 0 en una entity.
- La pose final es aleatoria por cadáver (`udaw:corpse_tilt`): cada uno queda tumbado en un punto ligeramente distinto (cabeza girada, brazos con distinta apertura, cuerpo algo ladeado), además de la variante de caída.
- 3 nuevos client entities del cadáver que reutilizan geometría y textura de los zombis originales:
  - `entity/corpse_zombiecomun.entity.json` (`udaw:corpse_zombiecomun`)
  - `entity/corpse_zombie_cuirassier.entity.json` (`udaw:corpse_zombie_cuirassier`)
  - `entity/corpse_zombierange.entity.json` (`udaw:corpse_zombierange`)

### Ragdoll extendido a todos los zombis del pack
- El ragdoll deja de ser un piloto: ahora **los 15 zombis** del pack dejan un cadáver al morir. Los 12 nuevos reutilizan las mismas 9 variantes de caída y las mismas capas físicas (`move`/`rotate`), pero cada uno necesita su propia variante de animación porque sus geometrías no comparten esqueleto.
- 6 ficheros de animación nuevos, derivados de `animations/corpse_ragdoll.animation.json` y **adaptados al esquema de huesos real de cada modelo**:
  - `animations/corpse_ragdoll_miner.animation.json` (`zombieminer`): compensa la *bind pose* de cabeza y brazos, que en ese modelo no están en cero.
  - `animations/corpse_ragdoll_pl.animation.json` (`plzombie`): el brazo izquierdo del modelo tiene una *bind pose* de casi -100° en X.
  - `animations/corpse_ragdoll_tnt.animation.json` (`zombietnt`): el brazo izquierdo **cuelga del brazo derecho**, así que su rotación y su posición se calculan con matrices para que no gire dos veces ni se despegue del hombro.
  - `animations/corpse_ragdoll_shovel.animation.json` (`zombie_shovel`): el brazo izquierdo es un hueso **raíz** (no cuelga del torso), así que se le calculan la rotación y el desplazamiento con matrices para que siga al torso y quede anclado al hombro.
  - `animations/corpse_ragdoll_pillager.animation.json` (`pillagerzombie`): los brazos se llaman `rightarm`/`leftarm` en minúscula y el hueso `body` tiene el pivote en los pies, así que el torso no puede inclinarse con él.
  - `animations/corpse_ragdoll_bodyroot.animation.json` (`zombie_fisher`, `zombie_boarder`, `vindicatorzombie`, `evocatorzombie`): la raíz es el hueso `body` (pivote y=24) en vez de `waist` (y=12); el offset de posición y el desplazamiento longitudinal se compensan para que el cuerpo caiga en el mismo sitio que en el resto de zombis. El fichero incluye las piernas `rightLeg`/`leftLeg` y `leg0`/`leg1` (vindicator) a la vez, porque un mismo archivo puede contener los dos juegos de nombres y el motor ignora los huesos que no existen en cada modelo.
  - `zombie_lance`, `zombie_igniter` y `zombiewc` reutilizan el esquema estándar (`animations/corpse_ragdoll.animation.json`).
- Las compensaciones se han calculado **sobre la geometría real** de cada modelo (pivotes, *bind pose* y jerarquía de huesos), no a ojo: el giro final de cada hueso es `bind + animación`, y los huesos que no existen en un modelo se ignoran solos.
- 12 client entities de cadáver nuevos, con la geometría y la textura exactas del zombi original:
  - `entity/corpse_zombieminer.entity.json`, `entity/corpse_zombie_lance.entity.json`, `entity/corpse_zombie_igniter.entity.json`, `entity/corpse_zombie_shovel.entity.json`, `entity/corpse_zombiewc.entity.json`, `entity/corpse_zombie_fisher.entity.json`, `entity/corpse_zombie_boarder.entity.json`, `entity/corpse_plzombie.entity.json`, `entity/corpse_pillagerzombie.entity.json`, `entity/corpse_vindicatorzombie.entity.json`, `entity/corpse_evocatorzombie.entity.json` y `entity/corpse_zombietnt.entity.json`.

### Animaciones del jugador (modelo guía)
- Se añade `models/humanoid_model.geo.json` (`geometry.humanoid_model`): un esqueleto humanoid de referencia, limpio y sin enlazar a las texturas de los zombis, para trabajar las animaciones del jugador sin ensuciar los modelos del pack.
- `animations/humanoid.custom.animation.json` se retoca sobre ese esqueleto: `animation.humanoid.tackled` reparte el movimiento entre los huesos `body` (la inclinación del torso) y `root` (el volteo de -90°), y se reajustan las posiciones de cabeza y brazos a esa nueva base.

### Textos del asedio
- El descanso entre oleadas pasa de 30 s a 20 s: se actualizan `udaw.raid.nextwave` y `udaw.raid.nextwave.death` en los 5 idiomas (`en_US`, `es_ES`, `es_MX`, `pt_BR` y `pt_PT`).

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
