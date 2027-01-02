FROM public.ecr.aws/docker/library/node:22-alpine
WORKDIR /app
COPY servidor.mjs provas.mjs laboratorios.json package.json ./
COPY publico ./publico
USER node
ENV NODE_OPTIONS=--max-old-space-size=72
CMD ["node","servidor.mjs"]
