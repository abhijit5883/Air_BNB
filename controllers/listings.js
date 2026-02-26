const Listing = require("../models/listing");
const axios = require("axios"); // add this at top of file

module.exports.index = async (req, res) => {
  let { search, category } = req.query;

  let query = {};

  // 🔍 Search by title OR location
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { location: { $regex: search, $options: "i" } },
    ];
  }

  // 🏷 Filter by category
  if (category) {
    query.category = category;
  }

  const allListings = await Listing.find(query).populate("reviews");

  // ⭐ Calculate Average Rating
  allListings.forEach((listing) => {
    if (listing.reviews.length > 0) {
      const total = listing.reviews.reduce((sum, review) => {
        return sum + review.rating;
      }, 0);

      listing.avgRating = (
        total / listing.reviews.length
      ).toFixed(1);
    } else {
      listing.avgRating = null;
    }
  });

  res.render("listings/index.ejs", {
    allListings,
    selectedCategory: category || null,
    searchQuery: search || "",
  });
};

module.exports.renderNewForm = (req, res) => {
  res.render("listings/new.ejs");
};
module.exports.showListing = async (req, res) => {
  let { id } = req.params;
  const listing = await Listing.findById(id)
    .populate({
      path: "reviews",
      populate: {
        path: "author",
      },
    })
    .populate("owner");
  if (!listing) {
    req.flash("error", "Listing you requested for does not exit!");
    res.redirect("/listings");
  }
  res.render("listings/show.ejs", { listing });
};

module.exports.createListing = async (req, res, next) => {
  let url = req.file.path;
  let filename = req.file.filename;

  const newListing = new Listing(req.body.listing);

  // 🔹 GEOAPIFY API CALL
  const response = await axios.get(
    "https://api.geoapify.com/v1/geocode/search",
    {
      params: {
        text: req.body.listing.location,
        apiKey: process.env.GEOAPIFY_KEY,
      },
    },
  );

  if (!response.data.features.length) {
    req.flash("error", "Invalid location!");
    return res.redirect("/listings/new");
  }

  const coordinates = response.data.features[0].geometry.coordinates;

  // 🔹 Save geometry
  newListing.geometry = {
    type: "Point",
    coordinates: coordinates, // [lng, lat]
  };

  newListing.owner = req.user._id;
  newListing.image = { url, filename };

  await newListing.save();

  req.flash("success", "New Listing Created!");
  res.redirect("/listings");
};
module.exports.renderEditForm = async (req, res) => {
  let { id } = req.params;
  const listing = await Listing.findById(id);
  if (!listing) {
    req.flash("error", "Listing you requested for does not exist!");
    res.redirect("/listings");
  }

  let originalImageUrl = listing.image.url;
  originalImageUrl = originalImageUrl.replace("/upload", "/upload/w_250");
  res.render("listings/edit.ejs", { listing, originalImageUrl });
};
module.exports.updateListing = async (req, res) => {
  let { id } = req.params;

  let listing = await Listing.findById(id);

  // Update basic fields
  listing.set(req.body.listing);

  
  if (req.body.listing.location) {
    const response = await axios.get(
      "https://api.geoapify.com/v1/geocode/search",
      {
        params: {
          text: req.body.listing.location,
          apiKey: process.env.GEOAPIFY_KEY,
        },
      },
    );

    if (response.data.features.length) {
      const coordinates = response.data.features[0].geometry.coordinates;

      listing.geometry = {
        type: "Point",
        coordinates: coordinates,
      };
    }
  }

  // Update image if new uploaded
  if (typeof req.file !== "undefined") {
    let url = req.file.path;
    let filename = req.file.filename;
    listing.image = { url, filename };
  }

  await listing.save();

  req.flash("success", "Listing Updated!");
  res.redirect(`/listings/${id}`);
};
module.exports.destroyListing = async (req, res) => {
  let { id } = req.params;
  let deletedListing = await Listing.findByIdAndDelete(id);
  console.log(deletedListing);
  req.flash("success", "Listing Deleted!");
  res.redirect("/listings");
};
