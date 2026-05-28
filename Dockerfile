# Use the official lightweight Node.js Alpine image matching our local version
FROM node:24-alpine

# Set the working directory inside the container
WORKDIR /usr/src/app

# Copy package descriptors first to take advantage of Docker layer caching
COPY package*.json ./

# Install only production dependencies to keep the image slim
RUN npm install --only=production

# Copy the rest of our application code into the container
COPY . .

# Expose the port our demo Express app will listen on
EXPOSE 3000

# Start the demo application
CMD ["npm", "start"]
