import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Walk the demo's MP4 box boundaries so strings in compressed frames cannot pass the test.
function boxes(data, type) {
  const matches = [];
  while (data.length) {
    const size = data.readUInt32BE(0);
    assert.ok(size >= 8 && size <= data.length, 'Invalid MP4 box size');
    if (data.toString('latin1', 4, 8) === type) matches.push(data.subarray(8, size));
    data = data.subarray(size);
  }
  return matches;
}

test('the 55-second demo contains a full-length audio track', async () => {
  const file = await readFile(new URL('../public/Aala-demo.mp4', import.meta.url));
  const [movie] = boxes(file, 'moov');
  const tracks = boxes(movie, 'trak').flatMap((track) => boxes(track, 'mdia'));
  const audio = tracks.find(
    (media) => boxes(media, 'hdlr')[0].toString('latin1', 8, 12) === 'soun',
  );
  assert.ok(audio, 'The demo video is missing its audio track');

  const [header] = boxes(audio, 'mdhd');
  // Version 1 stores creation, modification and duration as 64-bit values.
  const wide = header[0] === 1;
  const timescale = header.readUInt32BE(wide ? 20 : 12);
  const duration = wide ? Number(header.readBigUInt64BE(24)) : header.readUInt32BE(16);
  assert.ok(Math.abs(duration / timescale - 55) < 0.25, 'Audio should cover the whole demo');

  const [table] = boxes(boxes(audio, 'minf')[0], 'stbl');
  const [descriptions] = boxes(table, 'stsd');
  assert.ok(boxes(descriptions.subarray(8), 'mp4a').length, 'Expected MPEG-4 audio');
  assert.ok(boxes(table, 'stsz')[0].readUInt32BE(8) > 0, 'Expected audio samples');
});
