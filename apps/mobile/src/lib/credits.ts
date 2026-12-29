/**
 * Third-party pictures and fonts the app ships, for the Credits page (Phase 0, EX-05).
 *
 * The exercise drawings are CC BY-SA 4.0: the licence asks for the creator, the licence, a
 * link to it, and a note that they were changed. Sources: docs/exercise-library/LICENSES.md
 * (drawings), src/tracker/catalog/bodyMapPaths.ts (body map), src/theme/fonts.ts (fonts, each
 * package's LICENSE_FONT). Add a line here whenever the app takes in someone else's work.
 */
import { BODY_MAP_LICENSE } from '@/tracker/catalog/bodyMapPaths';

export interface Credit {
  id: string;
  /** What it is in the app, e.g. "Exercise drawings". */
  what: string;
  /** Who made it. */
  author: string;
  /** Where it comes from. */
  source: string;
  sourceUrl: string;
  /** The licence spelled out in words. */
  licenceName: string;
  licenceUrl: string;
  /** What ForgeAI changed, if anything. */
  changes?: string;
  /** Licence text that must travel with the app. */
  fullText?: string;
}

/**
 * F20: the RepDB free licence (term 2) asks for this exact visible link on the About/credits
 * screen. Do not reword it. Shown in Settings → About and on Credits.
 */
export const REPDB_CREDIT = 'Exercise data by RepDB (repdb.co)'; // member-words (licence wording, verbatim)
export const REPDB_URL = 'https://repdb.co';

/** The two free 3D sets behind our newest exercise pictures: each MIT text must travel with the app. */
const EXERCISE_3D_LICENSE = `MIT License

Copyright (c) 2026 Mustafa Cihat Aykaş

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
const GYM3D_LICENSE = `MIT License

Copyright (c) 2026 devteamdrew

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

export const CREDITS: readonly Credit[] = [
  {
    id: 'repdb',
    what: 'Exercise start and end pictures', // member-words
    author: 'RepDB', // member-words
    source: REPDB_CREDIT,
    sourceUrl: REPDB_URL,
    licenceName: 'RepDB Free Tier licence', // member-words
    licenceUrl: 'https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md',
    changes: 'Resized for the phone screen.', // member-words
  },
  {
    id: 'exercise-3d',
    what: 'Exercise pictures in 3D: the body and the movements', // member-words
    author: 'Mustafa Cihat Aykaş',
    source: 'Open 3D exercises on GitHub', // member-words
    sourceUrl: 'https://github.com/cihataykas/talktofit-3d-exercises',
    licenceName: 'MIT License',
    licenceUrl: 'https://opensource.org/license/mit',
    changes:
      'The main muscle is orange, some movements are made by MettleUp, and the pictures are resized for the phone screen.', // member-words
    fullText: EXERCISE_3D_LICENSE,
  },
  {
    id: 'gym3d',
    what: 'Exercise pictures in 3D: the machines and weights', // member-words
    author: 'devteamdrew',
    source: 'gym3d',
    sourceUrl: 'https://github.com/devteamdrew/gym3d',
    licenceName: 'MIT License',
    licenceUrl: 'https://opensource.org/license/mit',
    fullText: GYM3D_LICENSE,
  },
  {
    id: 'everkinetic',
    what: 'Exercise drawings',
    author: 'Greg Priday (Everkinetic)',
    source: 'Everkinetic open data',
    sourceUrl: 'https://github.com/everkinetic/data',
    licenceName: 'Creative Commons Attribution-ShareAlike 4.0 International',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    changes:
      'Recoloured to light lines for the dark screen and resized. The changed drawings are shared under the same licence.',
  },
  {
    id: 'body-map',
    what: 'Body map drawing',
    author: 'Hicham Elabbassi',
    source: 'react-native-body-highlighter 3.2.0',
    sourceUrl: 'https://www.npmjs.com/package/react-native-body-highlighter',
    licenceName: 'MIT License',
    licenceUrl: 'https://opensource.org/license/mit',
    changes: 'Split into MettleUp’s own muscle areas.',
    fullText: BODY_MAP_LICENSE,
  },
  {
    id: 'fonts',
    what: 'Fonts: Manrope, Sora, Space Grotesk',
    author: 'The Manrope, Sora and Space Grotesk Project Authors',
    source: 'Google Fonts',
    sourceUrl: 'https://fonts.google.com',
    licenceName: 'SIL Open Font License 1.1',
    licenceUrl: 'https://openfontlicense.org',
  },
];
