#!/bin/bash

# Load environment variables from .env
export $(cat .env | grep -v '^#' | xargs)

# Start servers
npm --prefix server run dev &
npm --prefix client run dev &

# Keep script running
wait
