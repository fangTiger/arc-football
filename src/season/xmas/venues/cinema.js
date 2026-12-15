import { sceneDressing } from './stage.js';
import { createAdventProgram } from '../../../cinema/advent-program.js';

export function mount(context) {
  const { state, interior, engine } = context;
  const program = createAdventProgram({ ...interior.seasonProgram, state, hearth: engine.webgl });
  const room = engine.webgl ? sceneDressing('cinema', {
    at: [0, 0, -14.27], width: 4.7, arrangement: 'wreath',
    room: false,
    display: [['tree', -17.5, 1.05, 0, 2.1], ['tree', 17.2, 1.05, 0, 2.1],
      ['pineSwag', -11.7, 18.44, .09, 1, { variant: 8 }],
      ['pineSwag', 11.7, 18.44, .09, 1, { variant: 8 }]],
  })(context) : undefined;
  return {
    ...room,
    state(next) { program.state(next); room?.state(next); },
    dispose() { program.dispose(); room?.dispose(); },
  };
}
