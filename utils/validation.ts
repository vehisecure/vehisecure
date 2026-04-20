
/**
 * Input Validation Utilities
 * 
 * Provides validation functions for user inputs to ensure data integrity
 * and security before sending to the backend.
 */

/**
 * Validate email format
 */
export const validateEmail = (email: string): { valid: boolean; error?: string } => {
  if (!email || email.trim().length === 0) {
    return { valid: false, error: "L'email est requis" };
  }
  
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { valid: false, error: "Format d'email invalide" };
  }
  
  if (email.length > 255) {
    return { valid: false, error: "L'email est trop long (max 255 caractères)" };
  }
  
  return { valid: true };
};

/**
 * Validate password strength
 */
export const validatePassword = (password: string): { valid: boolean; error?: string } => {
  if (!password || password.length === 0) {
    return { valid: false, error: "Le mot de passe est requis" };
  }
  
  if (password.length < 8) {
    return { valid: false, error: "Le mot de passe doit contenir au moins 8 caractères" };
  }
  
  if (password.length > 128) {
    return { valid: false, error: "Le mot de passe est trop long (max 128 caractères)" };
  }
  
  // Check for at least one uppercase, one lowercase, one number
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  
  if (!hasUppercase || !hasLowercase || !hasNumber) {
    return { 
      valid: false, 
      error: "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre" 
    };
  }
  
  return { valid: true };
};

/**
 * Validate name
 */
export const validateName = (name: string): { valid: boolean; error?: string } => {
  if (!name || name.trim().length === 0) {
    return { valid: false, error: "Le nom est requis" };
  }
  
  if (name.length < 2) {
    return { valid: false, error: "Le nom doit contenir au moins 2 caractères" };
  }
  
  if (name.length > 100) {
    return { valid: false, error: "Le nom est trop long (max 100 caractères)" };
  }
  
  // Only allow letters, spaces, hyphens, and apostrophes
  const nameRegex = /^[a-zA-ZÀ-ÿ\s'-]+$/;
  if (!nameRegex.test(name)) {
    return { valid: false, error: "Le nom contient des caractères invalides" };
  }
  
  return { valid: true };
};

/**
 * Validate phone number
 */
export const validatePhone = (phone: string): { valid: boolean; error?: string } => {
  if (!phone || phone.trim().length === 0) {
    return { valid: true }; // Phone is optional
  }
  
  // Remove spaces and hyphens
  const cleanPhone = phone.replace(/[\s-]/g, "");
  
  if (cleanPhone.length < 6 || cleanPhone.length > 15) {
    return { valid: false, error: "Numéro de téléphone invalide" };
  }
  
  // Only allow digits and + at the start
  const phoneRegex = /^\+?[0-9]+$/;
  if (!phoneRegex.test(cleanPhone)) {
    return { valid: false, error: "Le numéro de téléphone contient des caractères invalides" };
  }
  
  return { valid: true };
};

/**
 * Validate license plate
 */
export const validateLicensePlate = (plate: string): { valid: boolean; error?: string } => {
  if (!plate || plate.trim().length === 0) {
    return { valid: false, error: "La plaque d'immatriculation est requise" };
  }
  
  if (plate.length < 2 || plate.length > 15) {
    return { valid: false, error: "Format de plaque invalide" };
  }
  
  // Allow letters, numbers, and hyphens
  const plateRegex = /^[A-Z0-9-]+$/i;
  if (!plateRegex.test(plate)) {
    return { valid: false, error: "La plaque contient des caractères invalides" };
  }
  
  return { valid: true };
};

/**
 * Validate VIN (Vehicle Identification Number)
 */
export const validateVIN = (vin: string): { valid: boolean; error?: string } => {
  if (!vin || vin.trim().length === 0) {
    return { valid: true }; // VIN is optional for some vehicle types
  }
  
  // VIN should be exactly 17 characters
  if (vin.length !== 17) {
    return { valid: false, error: "Le VIN doit contenir exactement 17 caractères" };
  }
  
  // VIN should only contain alphanumeric characters (excluding I, O, Q)
  const vinRegex = /^[A-HJ-NPR-Z0-9]{17}$/i;
  if (!vinRegex.test(vin)) {
    return { valid: false, error: "Format de VIN invalide" };
  }
  
  return { valid: true };
};

/**
 * Sanitize text input to prevent XSS
 */
export const sanitizeText = (text: string): string => {
  if (!text) return "";
  
  return text
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
};

/**
 * Validate file upload
 */
export const validateFileUpload = (
  file: { size: number; type?: string; name?: string }
): { valid: boolean; error?: string } => {
  // Check file size (5MB max)
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    return { valid: false, error: "Le fichier est trop volumineux (max 5MB)" };
  }
  
  // Check file type if available
  if (file.type) {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "application/pdf",
    ];
    
    if (!allowedTypes.includes(file.type)) {
      return { valid: false, error: "Type de fichier non autorisé (JPG, PNG, PDF uniquement)" };
    }
  }
  
  // Check file extension if name is available
  if (file.name) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    const allowedExtensions = ["jpg", "jpeg", "png", "pdf"];
    
    if (!extension || !allowedExtensions.includes(extension)) {
      return { valid: false, error: "Extension de fichier non autorisée" };
    }
  }
  
  return { valid: true };
};
