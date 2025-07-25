import fs from 'fs';

export const convertImageToByteArray = async (imagePath) => {
  const buffer = fs.readFileSync(imagePath);
  return Array.from(buffer);
};
