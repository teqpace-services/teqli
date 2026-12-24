# Plain Node and the files deploy.sh gathers. Nothing is installed.
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY app /app
USER 1001:1001
WORKDIR /app
EXPOSE 8080
CMD ["node", "mcp/online/server.js"]
