"""
MediaBox - Servidor Flask para desarrollo local.
- Sirve todos los archivos estáticos del proyecto.
- Expone /api/save-catalog (POST) para guardar catalog.json.
- Expone /api/upload-image (POST) para subir portadas a images/.
- Expone /api/ping para detectar modo servidor.

⚠️  Solo para uso LOCAL. No lo subas a un servidor público sin
    añadir autenticación a /api/save-catalog y /api/upload-image.
"""
from flask import Flask, send_from_directory, jsonify, request
from pathlib import Path
import json
import os
import uuid

BASE_DIR = Path(__file__).resolve().parent
IMAGES_DIR = BASE_DIR / 'images'
IMAGES_DIR.mkdir(exist_ok=True)

ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'}
MAX_IMAGE_SIZE = 4 * 1024 * 1024  # 4 MB

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = MAX_IMAGE_SIZE + (512 * 1024)


# ---------- Rutas de la API ----------

@app.route('/api/ping')
def api_ping():
    return jsonify({'ok': True, 'mode': 'flask'})


@app.route('/api/save-catalog', methods=['POST'])
def api_save_catalog():
    try:
        data = request.get_json(silent=True)
        if not isinstance(data, dict) or 'items' not in data:
            return jsonify({'error': 'Payload inválido. Se esperaba {"items": [...]}'}), 400
        if not isinstance(data['items'], list):
            return jsonify({'error': '"items" debe ser una lista'}), 400

        target = BASE_DIR / 'catalog.json'
        with open(target, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

        return jsonify({'ok': True, 'count': len(data['items'])})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/upload-image', methods=['POST'])
def api_upload_image():
    if 'file' not in request.files:
        return jsonify({'error': 'No se envió archivo'}), 400
    file = request.files['file']
    if not file.filename:
        return jsonify({'error': 'Nombre de archivo vacío'}), 400

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        return jsonify({
            'error': f'Formato no permitido. Usa: {", ".join(sorted(ALLOWED_IMAGE_EXTENSIONS))}'
        }), 400

    # Validar tamaño
    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)
    if size > MAX_IMAGE_SIZE:
        return jsonify({'error': f'La imagen supera el máximo de {MAX_IMAGE_SIZE // (1024*1024)} MB'}), 400

    filename = f"{uuid.uuid4().hex}{ext}"
    filepath = IMAGES_DIR / filename
    file.save(str(filepath))

    return jsonify({'ok': True, 'url': f'images/{filename}'})


# ---------- Servir estáticos ----------

@app.route('/')
def home():
    return send_from_directory(BASE_DIR, 'index.html')


@app.route('/<path:filename>')
def static_files(filename):
    file_path = (BASE_DIR / filename).resolve()
    if not str(file_path).startswith(str(BASE_DIR)):
        return 'Forbidden', 403
    if file_path.is_file():
        return send_from_directory(BASE_DIR, filename)
    return 'Not found', 404


if __name__ == '__main__':
    print()
    print('=' * 58)
    print('  📀  MediaBox — Servidor de desarrollo')
    print('=' * 58)
    print('  Catálogo:  http://localhost:80/')
    print('  Admin:     http://localhost:80/admin.html')
    print('  (Ctrl+C para detener)')
    print('=' * 58)
    print()
    app.run(host='127.0.0.1', port=8080, debug=True, use_reloader=False)