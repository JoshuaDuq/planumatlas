import { expect, test } from 'vitest';
import { en, fr } from '../i18n/areas/scan.ts';
import { registrationReason, type RegistrationFailure } from './scan-error.ts';

test('a failed registration names its cause, the tool and the hemisphere, in the reader’s language', () => {
  const failures: RegistrationFailure[] = [
    { cause: 'exit', tool: 'mris_register', status: 1, side: 'right' },
    { cause: 'memory', tool: 'mris_sphere', side: 'left' },
    { cause: 'download', file: 'mris_inflate.wasm' },
    { cause: 'chunk' },
    { cause: 'licence' },
    { cause: 'worker', side: 'left' },
    { cause: 'worker' },
    { cause: 'fit' },
    { cause: 'unexpected' },
    { cause: 'cancelled' },
  ];
  const kept = ' Your scan keeps Desikan-Killiany.';
  expect(failures.map((failure) => registrationReason(en, failure))).toEqual([
    `The cortex could not be registered. mris_register exited with status 1 on the right hemisphere.${kept}`,
    `The cortex could not be registered. The browser ran out of memory for mris_sphere on the left hemisphere.${kept}`,
    `The cortex could not be registered. mris_inflate.wasm could not be downloaded; check the connection.${kept}`,
    `The cortex could not be registered. The code that registers it could not be downloaded. Check the connection, then reload the page.${kept}`,
    `The cortex could not be registered. FreeSurfer’s licence check refused the licence. Choose license.txt again in Open your scan.${kept}`,
    `The cortex could not be registered. The browser stopped the left hemisphere’s worker.${kept}`,
    `The cortex could not be registered. The browser stopped the worker processing the scan.${kept}`,
    `The cortex could not be registered. The surface fit stopped on this device’s graphics.${kept}`,
    `The cortex could not be registered. Something unexpected stopped it; the details are in the browser’s console.${kept}`,
    `The registration was cancelled.${kept}`,
  ]);
  expect(registrationReason(fr, failures[0]!)).toBe(
    'Le cortex n’a pas pu être recalé. mris_register s’est terminé avec le code 1 sur l’hémisphère droit. Votre IRM garde Desikan-Killiany.',
  );
});
