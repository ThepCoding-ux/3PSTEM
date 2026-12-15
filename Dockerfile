FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
RUN mkdir -p pdfjs && npm pack pdfjs-dist@4.10.38 --pack-destination /tmp \
    && tar -xzf /tmp/pdfjs-dist-4.10.38.tgz --strip-components=1 -C pdfjs \
      package/legacy/build/pdf.min.mjs package/legacy/build/pdf.worker.min.mjs package/cmaps package/standard_fonts \
    && rm /tmp/pdfjs-dist-4.10.38.tgz
COPY . .
USER node
EXPOSE 3096
CMD ["node", "server.js"]
