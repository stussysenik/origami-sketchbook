import sys
import json

def refine_text(text):
    # Minimalistic, "IA Writer" style text refinement
    # For now, just clean up and capitalize appropriately.
    refined = text.strip().capitalize()
    if not refined.endswith("."):
        refined += "."
    return refined

if __name__ == "__main__":
    input_text = sys.argv[1] if len(sys.argv) > 1 else "Hello world"
    refined = refine_text(input_text)
    
    print(json.dumps({
        "status": "ok",
        "original": input_text,
        "refined": refined,
        "style": "IA Writer Minimal"
    }))
