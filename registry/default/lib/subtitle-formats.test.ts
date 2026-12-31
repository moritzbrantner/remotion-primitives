import { describe, expect, it } from 'vitest';

import { detectSubtitleFormat, parseSubtitleText } from './subtitle-formats';

describe('subtitle format detection', () => {
  it('prefers a recognized file extension', () => {
    expect(detectSubtitleFormat('anything', 'captions.ass')).toBe('ass');
    expect(detectSubtitleFormat('anything', 'captions.srt?raw=1')).toBe('srt');
  });

  it('detects common text formats from content', () => {
    expect(detectSubtitleFormat('WEBVTT\n\n00:01.000 --> 00:02.000\nHello')).toBe('vtt');
    expect(detectSubtitleFormat('1\n00:00:01,000 --> 00:00:02,000\nHello')).toBe('srt');
    expect(detectSubtitleFormat('[00:01.50]Hello')).toBe('lrc');
  });
});

describe('SRT', () => {
  it('parses timing and inline formatting', () => {
    const track = parseSubtitleText({
      format: 'srt',
      input: '1\n00:00:01,250 --> 00:00:03,000\n<b>Hello</b> <i>world</i>',
    });

    expect(track.cues).toHaveLength(1);
    expect(track.cues[0].startMs).toBe(1250);
    expect(track.cues[0].endMs).toBe(3000);
    expect(track.cues[0].text).toBe('Hello world');
    expect(track.cues[0].spans[0].style?.fontWeight).toBe('bold');
    expect(track.cues[0].spans.at(-1)?.style?.fontStyle).toBe('italic');
  });

  it('turns <br> and <br /> into line breaks', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input: '1\n00:00:01,000 --> 00:00:02,000\nHello<br>World\n\n2\n00:00:03,000 --> 00:00:04,000\nHello<br />World<BR/>again\n',
    });

    expect(track.cues.map((cue) => cue.text)).toEqual(['Hello\nWorld', 'Hello\nWorld\nagain']);
  });

  it('keeps the surrounding style across a <br>', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input: '1\n00:00:01,000 --> 00:00:02,000\n<i>Hello<br>World</i> plain\n',
    });

    expect(track.cues[0].text).toBe('Hello\nWorld plain');
    expect(track.cues[0].spans.map((span) => [span.text, span.style?.fontStyle])).toEqual([
      ['Hello', 'italic'],
      ['\n', 'italic'],
      ['World', 'italic'],
      [' plain', undefined],
    ]);
  });

  it('keeps angle brackets that are not tags', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input:
        '1\n00:00:01,000 --> 00:00:02,000\n1 < 2 and 3 > 2\n\n2\n00:00:03,000 --> 00:00:04,000\n<3 you, <bob@example.com> & a<<b>b</b>\n',
    });

    expect(track.cues.map((cue) => cue.text)).toEqual(['1 < 2 and 3 > 2', '<3 you, <bob@example.com> & a<b']);
    expect(track.cues[1].spans.at(-1)).toMatchObject({ text: 'b', style: { fontWeight: 'bold' } });
  });

  it('splits cues at a separator line that holds only whitespace', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input: '1\n00:00:01,000 --> 00:00:02,000\nOne\n \n2\n00:00:03,000 --> 00:00:04,000\nTwo\n',
    });

    expect(track.cues.map((cue) => [cue.id, cue.startMs, cue.text])).toEqual([
      ['1', 1000, 'One'],
      ['2', 3000, 'Two'],
    ]);
  });
});

describe('WebVTT', () => {
  it('parses cue settings and voice markup', () => {
    const track = parseSubtitleText({
      format: 'vtt',
      input: 'WEBVTT\n\nintro\n00:00:01.000 --> 00:00:03.500 position:40% line:80% size:60% align:center\n<v Alice>Hello</v>',
    });

    expect(track.cues[0].id).toBe('intro');
    expect(track.cues[0].actor).toBe('Alice');
    expect(track.cues[0].position?.position).toBe('40%');
    expect(track.cues[0].position?.line).toBe('80%');
    expect(track.cues[0].position?.size).toBe('60%');
  });

  it('removes timestamp tags and keeps the text around them', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input: 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nOne <00:00:01.500>two <00:02.000>three, 1 < 2\n',
    });

    expect(track.cues[0].text).toBe('One two three, 1 < 2');
  });

  it('reads the classes and the name of a voice tag', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input: 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<v.loud Bob>Hello</v> there\n',
    });

    expect(track.cues[0].actor).toBe('Bob');
    expect(track.cues[0].text).toBe('Hello there');
    expect(track.cues[0].spans.map((span) => [span.text, span.classes])).toEqual([
      ['Hello', ['loud']],
      [' there', undefined],
    ]);
  });

  it('splits cues at a separator line that holds only whitespace', () => {
    const track = parseSubtitleText({
      format: 'auto',
      input: 'WEBVTT\n \n00:00:01.000 --> 00:00:02.000\nOne\n\t\n00:00:03.000 --> 00:00:04.000\nTwo\n',
    });

    expect(track.cues.map((cue) => cue.text)).toEqual(['One', 'Two']);
  });
});

describe('ASS/SSA', () => {
  const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,42,&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,2,2,30,30,24,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 2,0:00:01.00,0:00:04.00,Default,Alice,0,0,0,,{\\an8\\pos(640,80)\\fad(100,200)}Hello {\\b1}world{\\b0}
Dialogue: 3,0:00:05.00,0:00:07.00,Default,,0,0,0,,{\\k50}Ka{\\kf50}ra{\\ko100}oke`;

  it('preserves script layout, styles, layers, positioning, and fades', () => {
    const track = parseSubtitleText({ input: ass, format: 'ass' });
    expect(track.scriptWidth).toBe(1280);
    expect(track.scriptHeight).toBe(720);
    expect(track.cues).toHaveLength(2);
    expect(track.cues[0].layer).toBe(2);
    expect(track.cues[0].actor).toBe('Alice');
    expect(track.cues[0].position).toMatchObject({ x: 640, y: 80, alignment: 8 });
    expect(track.cues[0].fade).toEqual({ inMs: 100, outMs: 200 });
    expect(track.cues[0].style?.fontFamily).toBe('Arial');
    expect(track.cues[0].style?.fontSize).toBe(42);
  });

  it('preserves ASS karaoke timing as timed spans', () => {
    const track = parseSubtitleText({ input: ass, format: 'ass' });
    const spans = track.cues[1].spans;
    expect(spans.map((span) => [span.text, span.startOffsetMs, span.endOffsetMs])).toEqual([
      ['Ka', 0, 500],
      ['ra', 500, 1000],
      ['oke', 1000, 2000],
    ]);
  });

  it('applies font-name and style-reset overrides whose argument starts with a letter', () => {
    const track = parseSubtitleText({
      format: 'ass',
      input: `[V4+ Styles]
Format: Name, Fontname, Fontsize
Style: Default,Arial,20
Style: Alt,Times,50

[Events]
Format: Start, End, Style, Text
Dialogue: 0:00:01.00,0:00:04.00,Default,{\\fnGeorgia}a{\\rAlt}b{\\r}c{\\fnComic Sans MS\\fs30}d{\\fn}e`,
    });
    expect(track.cues[0].spans.map((span) => [span.text, span.style?.fontFamily, span.style?.fontSize])).toEqual([
      ['a', 'Georgia', 20],
      ['b', 'Times', 50],
      ['c', 'Arial', 20],
      ['d', 'Comic Sans MS', 30],
      ['e', 'Arial', 30],
    ]);
  });
});

describe('LRC and SBV', () => {
  it('uses the next LRC timestamp as the cue end', () => {
    const track = parseSubtitleText({ input: '[ar:Artist]\n[00:01.00]One\n[00:03.50]Two', format: 'lrc' });
    expect(track.metadata?.ar).toBe('Artist');
    expect(track.cues[0]).toMatchObject({ startMs: 1000, endMs: 3500, text: 'One' });
  });

  it('parses SBV blocks', () => {
    const track = parseSubtitleText({
      input: '0:00:01.000,0:00:02.500\nHello\n\n0:00:03.000,0:00:04.000\nWorld',
      format: 'sbv',
    });
    expect(track.cues.map((cue) => cue.text)).toEqual(['Hello', 'World']);
  });

  it('splits SBV blocks at a separator line that holds only whitespace', () => {
    const track = parseSubtitleText({
      input: '0:00:01.000,0:00:02.500\nHello<br>you\n  \n0:00:03.000,0:00:04.000\nWorld',
      format: 'sbv',
    });
    expect(track.cues.map((cue) => cue.text)).toEqual(['Hello\nyou', 'World']);
  });

  it('turns <br> into a line break in LRC', () => {
    const track = parseSubtitleText({ input: '[00:01.00]One<br>more\n[00:03.50]Two', format: 'lrc' });
    expect(track.cues[0].text).toBe('One\nmore');
  });
});

describe('JSON', () => {
  it('accepts Remotion-like caption arrays', () => {
    const track = parseSubtitleText({
      format: 'json',
      input: JSON.stringify([{ text: 'Hello', startMs: 100, endMs: 900 }]),
    });
    expect(track.cues[0]).toMatchObject({ text: 'Hello', startMs: 100, endMs: 900 });
  });
});
