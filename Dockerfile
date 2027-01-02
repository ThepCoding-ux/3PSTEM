FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
ARG BUILD_HASH=dev
ENV BUILD_HASH=${BUILD_HASH}
RUN mkdir -p pdfjs/legacy/build /tmp/pdfjs-extract \
    && npm pack pdfjs-dist@4.10.38 --pack-destination /tmp \
    && tar -xzf /tmp/pdfjs-dist-4.10.38.tgz -C /tmp/pdfjs-extract \
    && cp /tmp/pdfjs-extract/package/legacy/build/pdf.min.mjs /tmp/pdfjs-extract/package/legacy/build/pdf.worker.min.mjs pdfjs/legacy/build/ \
    && cp -r /tmp/pdfjs-extract/package/cmaps /tmp/pdfjs-extract/package/standard_fonts pdfjs/ \
    && rm -rf /tmp/pdfjs-extract /tmp/pdfjs-dist-4.10.38.tgz
COPY . .
USER node
EXPOSE 3096
CMD ["node", "server.js"]
