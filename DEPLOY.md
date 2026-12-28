# Despliegue en Oracle Cloud con Docker

Esta configuración levanta CampusQuiz con **2 contenedores**:
- `app`: Node.js + Express + Socket.IO + build de React (`client/dist`), con los datos persistidos en el volumen Docker `quiz-data` (`/data/db.json`).
- `caddy`: Proxy inverso con soporte automático de **WebSockets** y **HTTPS** (Let's Encrypt) si configuras un dominio.

## 1. Abrir puertos `80` y `443` en Oracle Cloud
Es el paso que más suele fallar en OCI porque hay que abrirlos en **dos sitios**:

1. **Consola de Oracle Cloud (VCN):**
   - Ve a *Networking → Virtual Cloud Networks → tu VCN → Subnets → Security List → Ingress Rules*.
   - Añade reglas para `0.0.0.0/0`, protocolo `TCP`, puertos `80` y `443`.
2. **Firewall interno de la VM (Ubuntu):**
   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```
   *(Si usas `ufw`: `sudo ufw allow 80/tcp && sudo ufw allow 443/tcp`.)*

## 2. Instalar Docker en la VM
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# Cierra sesión SSH y vuelve a entrar para aplicar el grupo docker
```

## 3. Subir el proyecto y configurar `.env`
```bash
cd campus-quiz
cp .env.example .env
nano .env
```
- **Para probar rápido con la IP pública:** deja `DOMAIN=:80` y `CORS_ORIGIN=*`.
- **Con dominio (recomendado, activa HTTPS automático):**
  ```env
  DOMAIN=quiz.tu-dominio.com
  CORS_ORIGIN=https://quiz.tu-dominio.com
  ```

## 4. Arrancar
```bash
docker compose up -d --build
```
Comprueba logs y estado:
```bash
docker compose ps
docker compose logs -f
```

## 5. Actualizar sin perder los tests
```bash
git pull   # o sube los nuevos archivos
docker compose up -d --build
```
El archivo `db.json` vive en el volumen `quiz-data`, así que **no se borra** al reconstruir la imagen.

## 6. Copia de seguridad de los tests
```bash
docker cp campus-quiz-app:/data/db.json ./db-backup.json
```
