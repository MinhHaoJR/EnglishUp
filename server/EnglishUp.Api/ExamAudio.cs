namespace EnglishUp.Api;

/// <summary>
/// Reads the learner's recorded answer: 16-bit mono PCM WAV at 16 kHz, the format the app records in and Gemini hears.
/// The audio is only measured and passed on to the model, never stored.
/// </summary>
public static class ExamAudio
{
    public const int Rate = 16000;
    public const int BytesPerSecond = Rate * 2;
    /// <summary>A gap in the speech this long counts as a long pause.</summary>
    public const double LongPauseSeconds = 2.0;
    private const int Frame = Rate / 50;

    public record Stats(double Seconds, double SpeechSeconds, int LongPauses, double LongestPause);

    /// <summary>The samples of a 16 kHz, 16-bit, mono PCM WAV file, or null for anything else.</summary>
    public static short[]? Read(ReadOnlySpan<byte> wav)
    {
        if (wav.Length < 44 || !wav[..4].SequenceEqual("RIFF"u8) || !wav[8..12].SequenceEqual("WAVE"u8)) return null;
        var format = false;
        var at = 12;
        while (at + 8 <= wav.Length)
        {
            var id = wav.Slice(at, 4);
            var size = BitConverter.ToInt32(wav.Slice(at + 4, 4));
            if (size < 0) return null;
            var body = at + 8;
            if (id.SequenceEqual("fmt "u8))
            {
                if (size < 16 || body + 16 > wav.Length) return null;
                var chunk = wav.Slice(body, 16);
                format = BitConverter.ToInt16(chunk[..2]) == 1 && BitConverter.ToInt16(chunk[2..4]) == 1
                    && BitConverter.ToInt32(chunk[4..8]) == Rate && BitConverter.ToInt16(chunk[14..16]) == 16;
                if (!format) return null;
            }
            else if (id.SequenceEqual("data"u8))
            {
                if (!format) return null;
                // A recorder that stops early may leave the size too large: keep what is there.
                var length = Math.Min(size, wav.Length - body) & ~1;
                var samples = new short[length / 2];
                for (var i = 0; i < samples.Length; i++) samples[i] = BitConverter.ToInt16(wav.Slice(body + 2 * i, 2));
                return samples;
            }
            at = body + size + (size & 1);
        }
        return null;
    }

    /// <summary>
    /// How long the learner spoke and paused: 20 ms frames above the room's noise level count as speech, and a gap of
    /// <see cref="LongPauseSeconds"/> or more between two stretches of speech is a long pause. Silence before the first
    /// word and after the last is not counted.
    /// </summary>
    public static Stats Measure(short[] samples)
    {
        var frames = samples.Length / Frame;
        if (frames == 0) return new(samples.Length / (double)Rate, 0, 0, 0);
        var levels = new double[frames];
        for (var f = 0; f < frames; f++)
        {
            double sum = 0;
            for (var i = f * Frame; i < (f + 1) * Frame; i++) sum += (double)samples[i] * samples[i];
            levels[f] = Math.Sqrt(sum / Frame);
        }
        // The quietest tenth of the recording is the room and speech is clearly louder than that; when the learner
        // talks the whole time there is no quiet tenth, so speech is also anything within 12 dB of the loudest frames.
        var sorted = levels.Order().ToArray();
        var floor = sorted[sorted.Length / 10];
        var loud = sorted[Math.Min(sorted.Length - 1, sorted.Length * 99 / 100)];
        var threshold = Math.Max(150, Math.Min(floor * 3, loud * 0.25));
        var speech = levels.Select(level => level > threshold).ToArray();
        var first = Array.IndexOf(speech, true);
        var seconds = samples.Length / (double)Rate;
        if (first < 0) return new(seconds, 0, 0, 0);
        var last = Array.LastIndexOf(speech, true);
        int spoken = 0, pauses = 0, gap = 0, longest = 0;
        for (var f = first; f <= last; f++)
        {
            if (speech[f])
            {
                spoken++;
                if (gap * Frame >= LongPauseSeconds * Rate) pauses++;
                longest = Math.Max(longest, gap);
                gap = 0;
            }
            else gap++;
        }
        return new(seconds, Math.Round(spoken * Frame / (double)Rate, 1), pauses,
            Math.Round(longest * Frame / (double)Rate, 1));
    }

    /// <summary>A 16 kHz, 16-bit mono PCM WAV file of these samples (for tests and tools).</summary>
    public static byte[] Wav(short[] samples)
    {
        var pcm = new byte[samples.Length * 2];
        Buffer.BlockCopy(samples, 0, pcm, 0, pcm.Length);
        return PiperSpeech.Wav(pcm, Rate);
    }
}
