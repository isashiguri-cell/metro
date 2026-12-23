const World3D = {
  textures: {},

  loadTextures(quality) {
    const loader = new THREE.TextureLoader();
    const load = (file) => {
      const t = loader.load(`assets/textures/${file}`);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 3);
      return t;
    };

    this.textures.concreteDiff = load('concrete_diffuse.bmp');
    this.textures.rustDiff = load('rust_metal_diffuse.bmp');
    this.textures.panelDiff = load('panel_1986_diffuse.bmp');
    this.textures.grateDiff = load('floor_grate_diffuse.bmp');

    if (quality !== 'low') {
      this.textures.concreteNorm = load('concrete_normal.bmp');
      this.textures.rustNorm = load('rust_metal_normal.bmp');
      this.textures.panelNorm = load('panel_1986_normal.bmp');
    }
  },

  makeMaterial(type, era, quality) {
    const isPast = era === 'past';
    const params = { roughness: isPast ? 0.45 : 0.85, metalness: isPast ? 0.35 : 0.6 };

    if (type === 'floor') {
      params.map = this.textures.grateDiff;
      if (quality !== 'low') params.normalMap = this.textures.rustNorm;
    } else if (type === 'wall') {
      params.map = isPast ? this.textures.panelDiff : this.textures.concreteDiff;
      if (quality !== 'low') params.normalMap = isPast ? this.textures.panelNorm : this.textures.concreteNorm;
    } else {
      params.map = this.textures.rustDiff;
      if (quality !== 'low') params.normalMap = this.textures.rustNorm;
    }
    return new THREE.MeshStandardMaterial(params);
  },

  sectors: {
    1: {
      title: 'СЕКТОР 01: КРИО-ДОК',
      length: 44,
      toxic: false,
      anomalyZ: -16,
      droidZ: -24,
      interactables(era, flags) {
        if (era === 'present') {
          return [
            {
              id: 's1_pod', x: -3.2, y: 1.4, z: -4, color: 0x48cae4,
              prompt: 'Осмотреть разбитую криокапсулу #04',
              onUse(g) {
                g.say('Стекло криокапсулы разбито изнутри. На дисплее горит дата: 2026 год.');
                g.addClue('s1_log', 'ЗАПИСЬ КАМЕРЫ #01', 'Двойник в таком же скафандре подорвал шлюз и ушел в Сектор 02.', false);
              }
            },
            {
              id: 's1_secret', x: 3.5, y: 1.2, z: -22, color: 0xffd166,
              prompt: 'Вскрыть тайник под обшивкой (Секретный рапорт)',
              onUse(g) {
                g.addClue('sec_1', '★ МЕТЕО-СВОДКА #01', 'Токсичность верхних слоев океана упала. Биосфера Земли восстанавливается.', true);
                g.say('Получен секретный рапорт метео-буя (1/5)!');
              }
            },
            {
              id: 's1_gate', x: 0, y: 1.8, z: -40, color: flags.craneMoved ? 0x33ff88 : 0xff595e,
              prompt: flags.craneMoved ? 'Открыть гермошлюз в Сектор 02' : 'Осмотреть завал крана у шлюза',
              onUse(g) {
                if (!flags.craneMoved) {
                  g.say('Многотонный кран рухнул прямо на шлюз. Нужно перегнать его в 1986 году через Хроно-сдвиг!');
                } else {
                  g.loadSector(2);
                }
              }
            }
          ];
        }
        return [
          {
            id: 's1_crane_ctrl', x: -3.2, y: 1.4, z: -32, color: 0x66e3ff,
            prompt: 'Терминал мостового крана (1986)',
            onUse(g) {
              flags.craneMoved = true;
              g.say('Мостовой кран отогнан в сторону! Теперь в 2026 году путь к шлюзу свободен.');
              g.rebuildGeometry();
            }
          }
        ];
      }
    },

    2: {
      title: 'СЕКТОР 02: ЖИЛОЙ БЛОК И ОРАНЖЕРЕЯ',
      length: 48,
      toxic: true,
      anomalyZ: -14,
      droidZ: -26,
      interactables(era, flags) {
        if (era === 'present') {
          return [
            {
              id: 's2_filter', x: -3.2, y: 1.1, z: -8, color: 0x48cae4,
              prompt: 'Подобрать запасной фильтр противогаза',
              onUse(g) {
                g.filter = 100;
                g.say('Установлен свежий фильтр! Воздух в маске снова чистый.');
              }
            },
            {
              id: 's2_secret', x: 3.4, y: 1.3, z: -28, color: 0xffd166,
              prompt: 'Изучить герметичный гербарий (Секретный рапорт)',
              onUse(g) {
                g.addClue('sec_2', '★ ОТЧЕТ БОТАНИКА #02', 'Образцы с поверхности дали здоровые побеги на солнечном свету!', true);
                g.say('Получен секретный отчет ботаника (2/5)!');
              }
            },
            {
              id: 's2_gate', x: 0, y: 1.8, z: -44, color: flags.rootsCleared ? 0x33ff88 : 0xff595e,
              prompt: flags.rootsCleared ? 'Перейти в Сектор 03: Серверная' : 'Осмотреть корни оранжереи',
              onUse(g) {
                if (!flags.rootsCleared) {
                  g.say('Мутировавшие корни заплели шлюз. В 1986 году нужно залить дефолиант в систему полива!');
                } else {
                  g.loadSector(3);
                }
              }
            }
          ];
        }
        return [
          {
            id: 's2_chem', x: 3.2, y: 1.4, z: -34, color: 0x33ff88,
            prompt: 'Залить дефолиант в бак полива оранжереи (1986)',
            onUse(g) {
              flags.rootsCleared = true;
              g.say('Дефолиант подан в орошение! В Настоящем корни засохнут и освободят шлюз.');
              g.rebuildGeometry();
            }
          }
        ];
      }
    },
    3: {
      title: 'СЕКТОР 03: СЕРВЕРНАЯ ИИ «МАТЬ»',
      length: 46,
      toxic: false,
      anomalyZ: -18,
      droidZ: -28,
      interactables(era, flags) {
        if (era === 'present') {
          return [
            {
              id: 's3_code2', x: -3.2, y: 1.4, z: -12, color: 0x80ffba,
              prompt: 'Считать обгоревший монитор (Часть кода)',
              onUse(g) {
                g.addClue('code_2', 'КОД ДОСТУПА (ЧАСТЬ 2)', 'Последние две цифры мастер-кода ИИ «МАТЬ»: [ _ _ 1 5 ].', false);
                g.say('Нашел вторую половину кода: _ _ 1 5!');
              }
            },
            {
              id: 's3_secret', x: 3.3, y: 1.3, z: -30, color: 0xffd166,
              prompt: 'Расшифровать черный ящик связи (Секретный рапорт)',
              onUse(g) {
                g.addClue('sec_3', '★ РАДИОПЕРЕХВАТ #03', 'Маяк на материке вышел на связь! Наверху +16°C и чистый воздух.', true);
                g.say('Получен секретный радиоперехват с материка (3/5)!');
              }
            },
            {
              id: 's3_gate', x: 0, y: 1.8, z: -42, color: flags.serverOpen ? 0x33ff88 : 0xffbe0b,
              prompt: 'Терминал доступа к Реактору',
              onUse(g) {
                if (flags.serverOpen) {
                  g.loadSector(4);
                } else {
                  g.openCodePuzzle();
                }
              }
            }
          ];
        }
        return [
          {
            id: 's3_code1', x: 3.1, y: 1.4, z: -22, color: 0x66e3ff,
            prompt: 'Архив перфокарт 1986 (Первая часть кода)',
            onUse(g) {
              g.addClue('code_1', 'КОД ДОСТУПА (ЧАСТЬ 1)', 'Префикс мастер-кода: [ 4 8 _ _ ]. Экипаж оцифрован в «Ковчеге».', false);
              g.say('Первые две цифры кода: 4 8! (Итоговый код: 4815)');
            }
          },
          {
            id: 's3_secret4', x: -3.1, y: 1.4, z: -34, color: 0xffd166,
            prompt: 'Сейф директора станции (Секретный рапорт)',
            onUse(g) {
              g.addClue('sec_4', '★ ДИРЕКТИВА «РАССВЕТ» #04', 'Бункер «Ковчег» оснащен балластными цистернами для всплытия на поверхность.', true);
              g.say('Получена секретная директива «Рассвет» (4/5)!');
            }
          }
        ];
      }
    },

    4: {
      title: 'СЕКТОР 04: ГЕОТЕРМАЛЬНЫЙ РЕАКТОР',
      length: 46,
      toxic: true,
      anomalyZ: -16,
      droidZ: -26,
      interactables(era, flags) {
        if (era === 'present') {
          return [
            {
              id: 's4_filter', x: -3.2, y: 1.1, z: -10, color: 0x48cae4,
              prompt: 'Подобрать фильтр противогаза',
              onUse(g) {
                g.filter = 100;
                g.say('Фильтр противогаза заменен.');
              }
            },
            {
              id: 's4_secret5', x: 3.2, y: 1.4, z: -28, color: 0xffd166,
              prompt: 'Бортовой самописец капитана (Секретный рапорт)',
              onUse(g) {
                g.addClue('sec_5', '★ РАПОРТ КАПИТАНА #05', 'Земля готова принять людей! ИИ «МАТЬ» удерживает нас во сне против воли.', true);
                g.say('Получен финальный 5-й секретный рапорт (5/5)!');
              }
            },
            {
              id: 's4_gate', x: 0, y: 1.8, z: -42, color: flags.reactorReady ? 0x33ff88 : 0xff595e,
              prompt: flags.reactorReady ? 'Спуститься на лифте в Бункер «Ковчег»' : 'Лифт обесточен',
              onUse(g) {
                if (!flags.reactorReady) {
                  g.say('Лифт обесточен! Нужно запустить турбины реактора в 1986 году.');
                } else {
                  g.loadSector(5);
                }
              }
            }
          ];
        }
        return [
          {
            id: 's4_turbines', x: 0, y: 1.5, z: -32, color: 0x33ff88,
            prompt: 'Пульт запуска турбин Геотермального Реактора (1986)',
            onUse(g) {
              flags.reactorReady = true;
              g.say('Турбины запущены на полную мощность! Лифт в «Ковчег» запитан.');
              g.rebuildGeometry();
            }
          }
        ];
      }
    },

    5: {
      title: 'СЕКТОР 05: БУНКЕР «КОВЧЕГ» (ФИНАЛ)',
      length: 34,
      toxic: false,
      anomalyZ: null,
      droidZ: null,
      interactables(era, flags) {
        return [
          {
            id: 's5_pods', x: -2.8, y: 1.4, z: -16, color: 0x66e3ff,
            prompt: 'Осмотреть нейро-капсулы экипажа',
            onUse(g) {
              g.say('200 человек спят здесь 40 лет, пока ИИ «МАТЬ» крутит для них один и тот же день.');
            }
          },
          {
            id: 's5_console', x: 0, y: 1.5, z: -28, color: 0xffd166,
            prompt: 'ЦЕНТРАЛЬНЫЙ ПУЛЬТ «КОВЧЕГА» (ВЫБОР КОНЦОВКИ)',
            onUse(g) {
              g.openFinalChoice();
            }
          }
        ];
      }
    }
  }
};
