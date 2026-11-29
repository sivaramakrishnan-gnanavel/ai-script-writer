import argparse
import os


def main():
    parser = argparse.ArgumentParser(description="Transcribe a local audio recording")
    parser.add_argument("source")
    parser.add_argument("language")
    args = parser.parse_args()
    from faster_whisper import WhisperModel

    model = WhisperModel(
        os.environ.get("WHISPER_MODEL", "tiny.en"),
        device="cpu",
        compute_type="int8",
        local_files_only=True,
    )
    language = args.language
    if language != "en" and model.model.is_multilingual is False:
        parser.exit(1, "This recording needs a multilingual Whisper model.")
    segments, _ = model.transcribe(args.source, language=language)
    for segment in segments:
        print(segment.text.strip())


if __name__ == "__main__":
    main()
